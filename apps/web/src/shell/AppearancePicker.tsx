import { Check, Lock } from 'lucide-react'
import { avatars, playerColors, type Action, type RoomView } from '@thodjod/shared'
import { PlayerAvatar } from './PlayerAvatar'
import styles from './AppearancePicker.module.css'

type Props = { room: RoomView; send: (action: Action) => void; disabled: boolean }

export function AppearancePicker({ room, send, disabled }: Props) {
  const me = room.players.find((p) => p.id === room.me)
  if (!me) return null
  const others = room.players.filter((p) => p.id !== room.me)
  const colorName = Object.entries(playerColors).find(([, color]) => color === me.color)?.[0]

  function choice(
    label: string,
    selected: boolean,
    owner: string | undefined,
    action: Extract<Action, { type: 'appearance' }>,
  ) {
    const title = owner ? label + ' · Taken by ' + owner : label
    return {
      type: 'button' as const,
      title,
      'aria-label': title,
      'aria-pressed': selected,
      'aria-disabled': disabled || !!owner,
      disabled: !!owner,
      onClick: () => {
        if (!disabled && !owner && !selected) send(action)
      },
    }
  }

  return (
    <section className={styles.picker} aria-label="Your seat">
      <div className={styles.heading}>
        <h2>Your seat</h2>
        <span aria-live="polite">
          {colorName} {me.avatar}
        </span>
      </div>
      <div className={styles.critters} role="group" aria-label="Critter">
        {avatars.map((avatar) => {
          const owner = others.find((p) => p.avatar === avatar)?.name
          const label = avatar[0]!.toUpperCase() + avatar.slice(1)
          return (
            <button
              key={avatar}
              {...choice(label, avatar === me.avatar, owner, { type: 'appearance', avatar })}
            >
              <PlayerAvatar player={{ avatar, color: me.color }} />
              {owner && <Lock size={14} aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <div className={styles.colors} role="group" aria-label="Seat color">
        {Object.entries(playerColors).map(([label, color]) => {
          const owner = others.find((p) => p.color === color)?.name
          return (
            <button
              key={color}
              style={{ backgroundColor: color }}
              {...choice(label, color === me.color, owner, { type: 'appearance', color })}
            >
              {owner ? (
                <Lock size={13} aria-hidden="true" />
              ) : color === me.color ? (
                <Check size={17} strokeWidth={3} aria-hidden="true" />
              ) : null}
            </button>
          )
        })}
      </div>
    </section>
  )
}
