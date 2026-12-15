import { MEMBER_COLORS } from '../lib/utils'

export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 text-[13px] font-semibold text-soft">Il tuo colore in casa</legend>
      <div className="flex justify-between gap-2">
        {MEMBER_COLORS.map((c) => {
          const on = c.hex.toLowerCase() === value.toLowerCase()
          return (
            <button
              key={c.hex}
              type="button"
              aria-label={c.name}
              aria-pressed={on}
              onClick={() => onChange(c.hex)}
              className="size-11 cursor-pointer rounded-full"
              style={{ background: c.hex, boxShadow: on ? '0 0 0 3px #0E1730, 0 0 0 5px #EEF1F8' : undefined }}
            />
          )
        })}
      </div>
    </fieldset>
  )
}
