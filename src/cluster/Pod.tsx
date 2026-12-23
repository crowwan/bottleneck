import type { ClusterPod } from './clusterData'

// 파드 칸 하나
export function Pod({ pod }: { pod: ClusterPod }) {
  return <i className="pod" data-pod={pod.state} data-other={pod.other || undefined} data-down={pod.down || undefined} />
}
