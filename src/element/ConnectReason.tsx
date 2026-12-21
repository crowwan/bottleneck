import './ConnectReason.css'

// 잇는 동안 이을 수 없는 블록 위에서 포인터 옆에 뜨는 이유 한 줄(SPEC-003 "잇기"의 이유 문장 표).
// 자리는 놓는 쪽이 정한다. 포인터로만 보이는 정보라 알림 영역으로 읽힌다
export function ConnectReason({ text }: { text: string }) {
  return (
    <p className="connect-reason" role="status">
      {text}
    </p>
  )
}
