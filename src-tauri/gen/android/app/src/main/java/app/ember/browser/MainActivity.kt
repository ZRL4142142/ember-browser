package app.ember.browser

import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var webEngine: EmberWebEngine? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    window.setBackgroundDrawable(ColorDrawable(Color.parseColor("#070708")))
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = false
    }
    // 主界面与叠加的网页 WebView 均通过 content 的内边距避让系统栏与输入法，
    // 这样前端上报的 CSS 像素坐标与叠加层坐标系保持一致。
    ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { _, insets ->
      val content = findViewById<View>(android.R.id.content)
      if (content != null) {
        val bars = insets.getInsets(
          WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
        )
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        content.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
      }
      WindowInsetsCompat.CONSUMED
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val engine = webEngine
        if (engine != null && engine.goBackIfPossible()) return
        finish()
      }
    })
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    // 主界面 WebView 创建后、加载应用 URL 之前注册原生桥接对象
    webView.setBackgroundColor(Color.parseColor("#070708"))
    val engine = EmberWebEngine(this, webView)
    webEngine = engine
    webView.addJavascriptInterface(engine, "EmberNative")
    webView.post { engine.attach() }
  }
}
