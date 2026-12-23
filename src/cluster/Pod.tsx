import type { ClusterPod } from './clusterData'

// 파드 칸 하나. 빈자리는 null
export function Pod({ pod }: { pod: ClusterPod | null }) {
  return <i className="pod" data-pod={pod?.state ?? 'empty'} data-other={pod?.other || undefined} data-down={pod?.down || undefined} />
}
