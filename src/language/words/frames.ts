// 구성도 틀의 이름표: 리전 ⊃ VPC ⊃ 서브넷 셋, 가용 영역
import { wordsOf } from '../language'

const ko = {
  vpc: 'VPC',
  public: '퍼블릭 서브넷',
  private: '프라이빗 서브넷',
  data: '데이터 서브넷',
  region: (code: string) => `리전 ${code}`,
  zones: (names: string) => `가용 영역 ${names}`,
}

const en = {
  vpc: 'VPC',
  public: 'Public subnet',
  private: 'Private subnet',
  data: 'Data subnet',
  region: (code) => `Region ${code}`,
  zones: (names) => `Availability Zones ${names}`,
} satisfies typeof ko

export const frameWords = wordsOf({ ko, en })
