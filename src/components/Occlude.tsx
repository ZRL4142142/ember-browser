import { useOcclude } from '@/lib/occlude';

/** 组件形式的遮挡登记，便于在 Headless UI 的 render prop 中使用。 */
export function Occlude({ active }: { active: boolean }) {
  useOcclude(active);
  return null;
}
