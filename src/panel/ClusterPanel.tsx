import { CLUSTER_NAME } from '../display/clusterHead'
import { SettingsPanel } from './SettingsPanel'

// 클러스터를 골랐을 때의 설정 패널(SPEC-010). 지금은 제목과 안내 한 줄이다. 노드 설정이 여기로 오는 것은 #231. 지우기·복제는 없다
export function ClusterPanel() {
  const head = (
    <div className="panel-head">
      <h2 className="panel-title">{CLUSTER_NAME}</h2>
    </div>
  )
  return (
    <SettingsPanel head={head}>
      <p className="panel-note">노드 설정은 EKS 컴퓨트를 고르면 "노드 확장"에 있습니다</p>
    </SettingsPanel>
  )
}
