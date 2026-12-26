package app.ember.browser

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.DownloadListener
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.roundToInt

/**
 * Android 原生网页引擎：在主界面 WebView 之上叠加多个原生 WebView 作为标签页。
 * 前端通过 window.EmberNative（JS Interface）调用，事件通过 window.__emberNativeEvent 回传。
 */
class EmberWebEngine(
  private val activity: MainActivity,
  private val mainWebView: WebView,
) {
  private val handler = Handler(Looper.getMainLooper())
  private val tabs = mutableMapOf<String, WebView>()
  private val knownUrls = mutableMapOf<String, String>()
  private val latestTitles = mutableMapOf<String, String>()
  private val findQueries = mutableMapOf<String, String>()
  private val downloadSeq = AtomicInteger(0)
  private var overlay: FrameLayout? = null
  private var activeId: String? = null
  private var attached = false

  private val density: Float
    get() = activity.resources.displayMetrics.density

  /** 在主 WebView 已完成 setContentView 后调用（post 到主线程）。 */
  fun attach() {
    if (attached) return
    attached = true
    val root = activity.findViewById<ViewGroup>(android.R.id.content) ?: return
    val container = FrameLayout(activity).apply {
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT,
      )
      isClickable = false
      isFocusable = false
      setBackgroundColor(Color.TRANSPARENT)
    }
    root.addView(container)
    overlay = container
  }

  private fun px(value: Double): Int {
    val raw = (value * density).roundToInt()
    return if (raw < 1) 1 else raw
  }

  private fun margin(value: Double): Int {
    val raw = (value * density).roundToInt()
    return if (raw < 0) 0 else raw
  }

  private fun isHttpUrl(raw: String): Boolean {
    val lower = raw.lowercase()
    return lower.startsWith("http://") || lower.startsWith("https://")
  }

  private fun emit(obj: JSONObject) {
    val script = "window.__emberNativeEvent && window.__emberNativeEvent(" + JSONObject.quote(obj.toString()) + ")"
    handler.post {
      try {
        mainWebView.evaluateJavascript(script, null)
      } catch (_: Exception) {
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* JS bridge methods (called on JavaBridge thread)                   */
  /* ---------------------------------------------------------------- */

  @JavascriptInterface
  fun createTab(tabId: String, url: String, x: Double, y: Double, width: Double, height: Double) {
    handler.post {
      if (!isHttpUrl(url)) return@post
      val existing = tabs[tabId]
      if (existing != null) {
        existing.loadUrl(url)
        return@post
      }
      val container = overlay ?: run {
        attach()
        overlay
      } ?: return@post
      val webView = buildWebView(tabId)
      webView.layoutParams = FrameLayout.LayoutParams(px(width), px(height)).apply {
        leftMargin = margin(x)
        topMargin = margin(y)
      }
      webView.visibility = View.INVISIBLE
      container.addView(webView)
      tabs[tabId] = webView
      knownUrls[tabId] = url
      webView.loadUrl(url)
    }
  }

  @JavascriptInterface
  fun activate(tabId: String?, x: Double, y: Double, width: Double, height: Double, focus: Boolean) {
    handler.post {
      activeId = tabId
      if (tabId == null) {
        for (webView in tabs.values) {
          webView.visibility = View.INVISIBLE
        }
        mainWebView.requestFocus()
        return@post
      }
      for ((id, webView) in tabs) {
        if (id == tabId) {
          if (width > 1.0 && height > 1.0) {
            applyBounds(webView, x, y, width, height)
          }
          webView.visibility = View.VISIBLE
          if (focus) webView.requestFocus()
        } else {
          webView.visibility = View.INVISIBLE
        }
      }
    }
  }

  @JavascriptInterface
  fun focusMain() {
    handler.post { mainWebView.requestFocus() }
  }

  @JavascriptInterface
  fun setBounds(tabId: String, x: Double, y: Double, width: Double, height: Double) {
    handler.post {
      val webView = tabs[tabId] ?: return@post
      applyBounds(webView, x, y, width, height)
    }
  }

  @JavascriptInterface
  fun navigate(tabId: String, url: String) {
    handler.post {
      if (!isHttpUrl(url)) return@post
      tabs[tabId]?.loadUrl(url)
    }
  }

  @JavascriptInterface
  fun goBack(tabId: String) {
    handler.post {
      val webView = tabs[tabId] ?: return@post
      if (webView.canGoBack()) webView.goBack()
    }
  }

  @JavascriptInterface
  fun goForward(tabId: String) {
    handler.post {
      val webView = tabs[tabId] ?: return@post
      if (webView.canGoForward()) webView.goForward()
    }
  }

  @JavascriptInterface
  fun reload(tabId: String) {
    handler.post { tabs[tabId]?.reload() }
  }

  @JavascriptInterface
  fun stop(tabId: String) {
    handler.post { tabs[tabId]?.stopLoading() }
  }

  @JavascriptInterface
  fun setZoom(tabId: String, factor: Double) {
    handler.post {
      val webView = tabs[tabId] ?: return@post
      val percent = (factor * 100.0).roundToInt().coerceIn(50, 300)
      webView.settings.textZoom = percent
    }
  }

  @JavascriptInterface
  fun find(tabId: String, query: String, forward: Boolean) {
    handler.post {
      val webView = tabs[tabId] ?: return@post
      val normalized = query.trim()
      if (normalized.isEmpty()) return@post
      if (findQueries[tabId] != normalized) {
        findQueries[tabId] = normalized
        webView.findAllAsync(normalized)
      } else {
        webView.findNext(forward)
      }
    }
  }

  @JavascriptInterface
  fun closeTab(tabId: String) {
    handler.post {
      val webView = tabs.remove(tabId) ?: return@post
      knownUrls.remove(tabId)
      latestTitles.remove(tabId)
      findQueries.remove(tabId)
      if (activeId == tabId) activeId = null
      overlay?.removeView(webView)
      webView.stopLoading()
      webView.destroy()
    }
  }

  @JavascriptInterface
  fun openDevtools(tabId: String) {
    // 移动端不提供独立开发者工具窗口
  }

  @JavascriptInterface
  fun runtimeInfo(): String? {
    val info = JSONObject()
    val packageInfo = try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WebView.getCurrentWebViewPackage() else null
    } catch (_: Exception) {
      null
    }
    val appVersion = try {
      activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: "0.1.0"
    } catch (_: Exception) {
      "0.1.0"
    }
    info.put("engine", "Android System WebView")
    info.put("version", packageInfo?.versionName ?: "未知")
    info.put("platform", "android")
    info.put("arch", Build.SUPPORTED_ABIS.firstOrNull() ?: "arm64")
    info.put("appVersion", appVersion)
    info.put(
      "downloadsDir",
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) "系统下载目录/Ember" else "应用专属下载目录/Ember",
    )
    info.put("webviewMulti", false)
    return info.toString()
  }

  /* ---------------------------------------------------------------- */
  /* Native helpers                                                    */
  /* ---------------------------------------------------------------- */

  fun goBackIfPossible(): Boolean {
    val id = activeId ?: return false
    val webView = tabs[id] ?: return false
    if (webView.canGoBack()) {
      webView.goBack()
      return true
    }
    return false
  }

  /** 打开下载记录视图等非网页界面时，由前端调用 activate(null) 隐藏所有标签页。 */
  private fun applyBounds(webView: WebView, x: Double, y: Double, width: Double, height: Double) {
    val lp = FrameLayout.LayoutParams(px(width), px(height)).apply {
      leftMargin = margin(x)
      topMargin = margin(y)
    }
    webView.layoutParams = lp
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun buildWebView(tabId: String): WebView {
    val webView = WebView(activity)
    webView.setBackgroundColor(Color.parseColor("#08080A"))
    webView.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      databaseEnabled = true
      mediaPlaybackRequiresUserGesture = false
      javaScriptCanOpenWindowsAutomatically = false
      setSupportZoom(true)
      builtInZoomControls = true
      displayZoomControls = false
      useWideViewPort = true
      loadWithOverviewMode = true
      cacheMode = WebSettings.LOAD_DEFAULT
    }

    webView.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        return handleScheme(tabId, request.url)
      }

      override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
        if (url == null) return
        knownUrls[tabId] = url
        val event = JSONObject()
        event.put("type", "load-start")
        event.put("tabId", tabId)
        event.put("url", url)
        emit(event)
      }

      override fun onPageFinished(view: WebView, url: String?) {
        if (url == null) return
        knownUrls[tabId] = url
        val event = JSONObject()
        event.put("type", "load-end")
        event.put("tabId", tabId)
        event.put("url", url)
        emit(event)
        emitTitle(tabId, view.title)
      }

      override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
        if (url == null) return
        if (knownUrls[tabId] != url) {
          knownUrls[tabId] = url
          val event = JSONObject()
          event.put("type", "url-changed")
          event.put("tabId", tabId)
          event.put("url", url)
          emit(event)
        }
      }

      override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
        if (!request.isForMainFrame) return
        // 与桌面端一致：仅结束加载指示，由 WebView 自身展示网络错误页
        val event = JSONObject()
        event.put("type", "load-end")
        event.put("tabId", tabId)
        event.put("url", request.url.toString())
        emit(event)
      }
    }

    webView.webChromeClient = object : WebChromeClient() {
      override fun onReceivedTitle(view: WebView, title: String?) {
        emitTitle(tabId, title)
      }
    }

    webView.setFindListener { _, numberOfMatches, _ ->
      val query = findQueries[tabId]
      if (!query.isNullOrEmpty()) {
        val event = JSONObject()
        event.put("type", "find")
        event.put("tabId", tabId)
        event.put("query", query)
        event.put("found", numberOfMatches > 0)
        emit(event)
      }
    }

    webView.setDownloadListener(DownloadListener { url, _, contentDisposition, mimeType, _ ->
      startDownload(url, contentDisposition, mimeType)
    })
    return webView
  }

  private fun handleScheme(tabId: String, uri: Uri): Boolean {
    val scheme = uri.scheme?.lowercase() ?: ""
    return when (scheme) {
      "http", "https", "about", "data", "blob", "javascript" -> false
      "mailto", "tel" -> {
        try {
          val intent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          activity.startActivity(intent)
        } catch (_: Exception) {
          val event = JSONObject()
          event.put("type", "blocked")
          event.put("tabId", tabId)
          event.put("message", "无法打开外部应用")
          emit(event)
        }
        true
      }
      "ember-action" -> {
        val action = uri.lastPathSegment
        if (!action.isNullOrEmpty() && Regex("[a-z0-9-]{1,48}").matches(action)) {
          val event = JSONObject()
          event.put("type", "action")
          event.put("tabId", tabId)
          event.put("action", action)
          emit(event)
        }
        true
      }
      else -> {
        val event = JSONObject()
        event.put("type", "blocked")
        event.put("tabId", tabId)
        event.put("message", "已拦截不支持的协议：" + scheme)
        emit(event)
        true
      }
    }
  }

  private fun emitTitle(tabId: String, title: String?) {
    val trimmed = title?.trim().orEmpty()
    if (trimmed.isEmpty()) return
    if (latestTitles[tabId] == trimmed) return
    latestTitles[tabId] = trimmed
    val event = JSONObject()
    event.put("type", "title")
    event.put("tabId", tabId)
    event.put("title", trimmed)
    emit(event)
  }

  private fun sanitizeFilename(raw: String): String {
    val cleaned = buildString {
      for (ch in raw) {
        if (ch.isISOControl() || ch in "/\\:*?\"<>|") append('_') else append(ch)
      }
    }.trim().trim('.')
    val name = if (cleaned.isEmpty()) "download.bin" else cleaned
    return if (name.length > 120) name.take(120) else name
  }

  private fun uniqueFileName(dir: File, filename: String): String {
    if (!File(dir, filename).exists()) return filename
    val dot = filename.lastIndexOf('.')
    val stem = if (dot > 0) filename.substring(0, dot) else filename
    val ext = if (dot > 0) filename.substring(dot) else ""
    for (i in 1..999) {
      val candidate = stem + " (" + i + ")" + ext
      if (!File(dir, candidate).exists()) return candidate
    }
    return stem + "-" + System.currentTimeMillis() + ext
  }

  private fun startDownload(url: String, contentDisposition: String?, mimeType: String?) {
    if (!isHttpUrl(url)) return
    val uri = Uri.parse(url)
    val rawName = try {
      URLUtil.guessFileName(url, contentDisposition, mimeType)
    } catch (_: Exception) {
      "download.bin"
    }
    val filename = sanitizeFilename(rawName)
    val id = "dl-" + System.currentTimeMillis() + "-" + downloadSeq.incrementAndGet()
    val baseName = "Ember"
    val publicDir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), baseName)
    val request = DownloadManager.Request(uri).apply {
      setMimeType(mimeType)
      setTitle(filename)
      setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
      setAllowedOverMetered(true)
      setAllowedOverRoaming(true)
    }
    val expectedFile: File
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val unique = uniqueFileName(publicDir, filename)
      request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, baseName + "/" + unique)
      expectedFile = File(publicDir, unique)
    } else {
      val dir = File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), baseName)
      dir.mkdirs()
      val unique = uniqueFileName(dir, filename)
      val file = File(dir, unique)
      request.setDestinationUri(Uri.fromFile(file))
      expectedFile = file
    }
    val manager = activity.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
    if (manager == null) {
      emitDownloadFinished(id, url, filename, expectedFile, false)
      return
    }
    try {
      val downloadId = manager.enqueue(request)
      val started = JSONObject()
      started.put("id", id)
      started.put("url", url)
      started.put("filename", expectedFile.name)
      started.put("path", expectedFile.absolutePath)
      started.put("state", "started")
      started.put("success", true)
      val event = JSONObject()
      event.put("type", "download")
      event.put("tabId", "download")
      event.put("download", started)
      emit(event)

      Thread {
        var success = false
        var attempts = 0
        while (attempts < 3600) {
          attempts++
          try {
            Thread.sleep(500)
          } catch (_: InterruptedException) {
            break
          }
          var status = -1
          val cursor = try {
            manager.query(DownloadManager.Query().setFilterById(downloadId))
          } catch (_: Exception) {
            null
          }
          if (cursor != null) {
            try {
              if (cursor.moveToFirst()) {
                status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
              }
            } finally {
              cursor.close()
            }
          }
          if (status == DownloadManager.STATUS_SUCCESSFUL) {
            success = true
            break
          }
          if (status == DownloadManager.STATUS_FAILED) {
            success = false
            break
          }
        }
        emitDownloadFinished(id, url, expectedFile.name, expectedFile, success)
      }.start()
    } catch (_: Exception) {
      emitDownloadFinished(id, url, filename, expectedFile, false)
    }
  }

  private fun emitDownloadFinished(id: String, url: String, filename: String, file: File, success: Boolean) {
    val payload = JSONObject()
    payload.put("id", id)
    payload.put("url", url)
    payload.put("filename", filename)
    payload.put("path", file.absolutePath)
    payload.put("state", "finished")
    payload.put("success", success)
    if (success && file.exists()) {
      payload.put("sizeBytes", file.length())
    }
    val event = JSONObject()
    event.put("type", "download")
    event.put("tabId", "download")
    event.put("download", payload)
    emit(event)
  }
}
