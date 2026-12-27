import type { ReactElement } from 'react'
import type { Avatar, PlayerColor } from '@thodjod/shared'

const ink = '#402c24'
const ivory = '#fffaf1'
const bill = '#f4b357'

function eyes(x: number, y: number, radius = 3) {
  return (
    <g fill={ink} stroke="none">
      <ellipse cx={x} cy={y} rx={radius} ry={radius + 0.6} />
      <ellipse cx={100 - x} cy={y} rx={radius} ry={radius + 0.6} />
    </g>
  )
}

const smile = <path d="M41 63q3 6 9 0q6 6 9 0M50 63v-4M47 58h6l-3 3z" fill={ink} />

const faces: Record<Avatar, ReactElement> = {
  fox: (
    <>
      <path
        fill={ivory}
        stroke="none"
        d="M18 60Q34 59 50 71Q66 59 82 60L80 65Q50 94 20 65Z M25 44Q20 31 25 22L36 37Z M75 44Q80 31 75 22L64 37Z"
      />
      <path d="M24 21Q18 30 24 49L17 60L21 63L18 65Q50 95 82 65L79 63L83 60L76 49Q82 30 76 21Q69 22 58 33Q50 31 42 33Q31 22 24 21ZM24 21Q32 30 35 37L29 43M76 21Q68 30 65 37L71 43M34 56Q38 55 41 59M66 56Q62 55 59 59" />
      <path fill={ink} d="M47 69Q50 68 53 69Q50 75 47 69Z" />
    </>
  ),
  bear: (
    <>
      <path d="M22 41C10 32 26 14 36 27Q50 22 64 27C74 14 90 32 78 41C91 72 69 79 50 79S9 72 22 41Z" />
      <path fill={ivory} d="M25 36C20 31 27 25 31 30ZM75 36C80 31 73 25 69 30Z" />
      <ellipse fill={ivory} stroke="none" cx="50" cy="61" rx="13" ry="11" />
      {eyes(37, 50, 2.6)}
      <ellipse fill={ink} cx="50" cy="58" rx="4" ry="2" />
    </>
  ),
  owl: (
    <>
      <path d="M23 38Q19 35 19 31L24 32Q21 28 22 23Q30 31 36 29Q50 24 64 29Q70 31 78 23Q79 28 76 32L81 31Q81 35 77 38C89 60 76 78 50 78S11 60 23 38Z" />
      {[37, 63].map((x) => (
        <g key={x} fill={ivory}>
          <circle cx={x} cy="52" r="14" stroke="none" />
          <circle cx={x} cy="52" r="7" />
          <circle cx={x} cy="52" r="2.6" fill={ink} />
        </g>
      ))}
      <path fill={ivory} d="M46 60L50 55L54 60L50 66Z" />
    </>
  ),
  frog: (
    <>
      <path d="M23 41C16 24 36 17 42 31Q50 29 58 31C64 17 84 24 77 41C95 63 72 77 50 77S5 63 23 41ZM36 53Q50 62 64 53M46 46l.5 1M54 46l-.5 1" />
      {eyes(32, 35, 3.6)}
    </>
  ),
  cat: (
    <>
      <path d="M22 44Q19 28 24 21Q32 22 40 30Q50 27 60 30Q68 22 76 21Q81 28 78 44C88 71 70 80 50 80S12 71 22 44Z" />
      <path fill={ivory} d="M27 38L27 27L34 33M73 38L73 27L66 33" />
      {eyes(37, 53)}
      {smile}
      <path d="M15 58L27 60M16 67L27 65M85 58L73 60M84 67L73 65" />
    </>
  ),
  bunny: (
    <>
      <path d="M33 48C18 25 25 8 33 15Q42 21 44 43Q50 41 56 43Q58 21 67 15C75 8 82 25 67 48C89 76 68 86 50 86S11 76 33 48Z" />
      <path
        fill={ivory}
        stroke="none"
        d="M38 45Q25 22 31 20Q36 20 40 43ZM62 45Q75 22 69 20Q64 20 60 43Z"
      />
      {eyes(38, 61, 2.6)}
      <ellipse fill={ivory} stroke="none" cx="50" cy="72" rx="12" ry="8" />
      <g transform="translate(10 20) scale(.8)">{smile}</g>
    </>
  ),
  duck: (
    <>
      <path d="M20 52Q22 30 42 25Q36 18 46 22Q43 13 52 21Q53 16 58 24Q78 30 80 52C92 77 65 81 50 81S8 77 20 52Z" />
      {eyes(36, 51)}
      <path
        fill={bill}
        d="M34 66Q50 82 66 66M34 61C42 61 43 54 50 54S58 61 66 61Q73 69 50 68Q27 69 34 61Z"
      />
      <path d="M47 60h.1M53 60h.1" />
    </>
  ),
  penguin: (
    <>
      <path d="M50 21C8 21 4 80 50 80S92 21 50 21Z" />
      <path fill={ivory} d="M50 80C9 80 21 23 41 39Q48 44 50 55Q52 44 59 39C79 23 91 80 50 80Z" />
      {eyes(36, 52, 2.6)}
      <path fill={bill} d="M42 58Q50 49 58 58L50 64Z" />
    </>
  ),
  dog: (
    <>
      <path d="M24 57C22 88 78 88 76 57M30 34C28 38 29 62 20 61Q15 61 11 46Q9 41 15 36L25 27Q29 23 35 25Q50 19 65 25Q71 23 75 27L85 36Q91 41 89 46Q85 61 80 61C71 62 72 38 70 34" />
      {eyes(38, 48)}
      <ellipse fill={ivory} stroke="none" cx="50" cy="63" rx="16" ry="12" />
      <ellipse fill={ink} cx="50" cy="57" rx="4" ry="2.4" />
      {smile}
    </>
  ),
  otter: (
    <>
      <path d="M21 44Q12 31 26 33Q50 14 74 33Q88 31 79 44C94 87 6 87 21 44Z" />
      <path fill={ivory} stroke="none" d="M21 57Q38 45 50 54Q62 45 79 57C73 81 27 81 21 57Z" />
      {eyes(35, 47)}
      <path fill={ink} d="M44 52Q50 48 56 52Q50 59 44 52Z" />
      <path d="M50 56C50 65 37 65 37 60M50 56C50 65 63 65 63 60M13 58L27 56M16 65L27 61M87 58L73 56M84 65L73 61" />
    </>
  ),
  hedgehog: (
    <>
      <path d="M29 72L14 67L18 58L12 57L18 48L13 45L21 38L19 33L28 31L27 24L36 26L38 20L45 24L50 17L55 24L62 20L64 26L73 24L72 31L81 33L79 38L87 45L82 48L88 57L82 58L86 67L71 72" />
      <path
        fill={ivory}
        d="M25 49Q18 37 30 36Q35 36 37 41Q42 39 50 45Q58 39 63 41Q65 36 70 36Q82 37 75 49C91 87 9 87 25 49Z"
      />
      {eyes(38, 57, 2.6)}
      <path fill={ink} d="M47 62H53L50 65Z" />
      <path d="M44 68Q50 73 56 68" />
    </>
  ),
  koala: (
    <>
      <path
        fill="currentColor"
        d="M24 57C10 57 6 48 10 41C7 33 18 18 30 26Q34 28 36 33H64Q66 28 70 26C82 18 93 33 90 41C94 48 90 57 76 57Z"
      />
      <circle cx="24" cy="42" r="10" fill={ivory} stroke="none" />
      <circle cx="76" cy="42" r="10" fill={ivory} stroke="none" />
      <path fill="currentColor" d="M50 29C18 29 12 79 50 79S82 29 50 29Z" />
      {eyes(37, 54, 2.6)}
      <ellipse fill={ivory} stroke="none" cx="50" cy="66" rx="10" ry="7" />
      <ellipse fill={ink} cx="50" cy="58" rx="5" ry="7" />
      <path d="M46 68Q50 71 54 68" />
    </>
  ),
}

export function PlayerAvatar({
  player,
  className,
}: {
  player: { id?: string; avatar: Avatar; color: PlayerColor }
  className?: string
}) {
  return (
    <svg
      data-avatar-player={player.id}
      className={className}
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox="0 0 100 100"
      color={player.color}
    >
      <circle cx="50" cy="50" r="50" fill="currentColor" />
      <g stroke={ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {faces[player.avatar]}
      </g>
    </svg>
  )
}
