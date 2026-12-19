// Icone disegnate delle faccende, divise per stanza. Nel database si salva la chiave (es. 'cooking-pot').
import {
  AppWindow, Apple, Armchair, Axe, Baby, Banknote, Bath, BedDouble, Bike, Bird, Blinds, BookOpen, Brush, Bubbles, CalendarCheck,
  Car, Carrot, Cat, ChefHat, Coffee, Container, CookingPot, Dog, DoorOpen, Droplets, Dumbbell, Fish, Flame, Flower2, Footprints,
  GlassWater, Hammer, Heater, Key, Lamp, Leaf, Lightbulb, Mail, Microwave, Milk, Package, Paintbrush, PawPrint, Pill, Plug, Receipt,
  Recycle, Refrigerator, Scissors, Shirt, ShoppingBag, ShoppingCart, Shovel, ShowerHead, Snowflake, Sofa, Soup, Sparkles, SprayCan,
  Sprout, Sun, Thermometer, Toilet, Trash2, Trees, Umbrella, UtensilsCrossed, WashingMachine, Waves, Wind, Wine, Wrench,
  type LucideIcon,
} from 'lucide-react'

type Group = { name: string; color: string; icons: [string, string, LucideIcon][] }

// colori del tema: corallo, azzurro, ambra, crema
const CORAL = '#F7A48F', BLUE = '#B9CDFA', AMBER = '#F8D88F', CREAM = '#EEF1F8'

export const ICON_GROUPS: Group[] = [
  { name: 'Cucina', color: CORAL, icons: [
    ['utensils', 'Piatti', UtensilsCrossed], ['cooking-pot', 'Cucinare', CookingPot], ['chef-hat', 'Chef', ChefHat],
    ['refrigerator', 'Frigo', Refrigerator], ['microwave', 'Microonde', Microwave], ['coffee', 'Caffè', Coffee],
    ['soup', 'Zuppa', Soup], ['glass-water', 'Bicchieri', GlassWater], ['apple', 'Frutta', Apple],
    ['carrot', 'Verdura', Carrot], ['milk', 'Latte', Milk], ['wine', 'Vino', Wine],
  ] },
  { name: 'Pulizie', color: BLUE, icons: [
    ['sparkles', 'Pulire', Sparkles], ['spray-can', 'Spray', SprayCan], ['brush', 'Scopa', Brush],
    ['wind', 'Aspirapolvere', Wind], ['droplets', 'Lavare', Droplets], ['bubbles', 'Sapone', Bubbles],
    ['trash-2', 'Spazzatura', Trash2], ['recycle', 'Differenziata', Recycle], ['container', 'Bidone', Container],
  ] },
  { name: 'Bagno e bucato', color: BLUE, icons: [
    ['bath', 'Vasca', Bath], ['shower-head', 'Doccia', ShowerHead], ['toilet', 'WC', Toilet], ['waves', 'Acqua', Waves],
    ['washing-machine', 'Lavatrice', WashingMachine], ['shirt', 'Vestiti', Shirt], ['sun', 'Stendere', Sun], ['scissors', 'Cucito', Scissors],
  ] },
  { name: 'Casa', color: CREAM, icons: [
    ['bed-double', 'Letto', BedDouble], ['sofa', 'Divano', Sofa], ['armchair', 'Poltrona', Armchair], ['lamp', 'Lampada', Lamp],
    ['app-window', 'Finestre', AppWindow], ['blinds', 'Tapparelle', Blinds], ['lightbulb', 'Luci', Lightbulb], ['heater', 'Stufa', Heater],
    ['thermometer', 'Riscaldamento', Thermometer], ['plug', 'Elettricità', Plug], ['wrench', 'Riparare', Wrench], ['hammer', 'Martello', Hammer],
    ['paintbrush', 'Pittura', Paintbrush], ['key', 'Chiavi', Key], ['door-open', 'Porta', DoorOpen],
  ] },
  { name: 'Fuori', color: AMBER, icons: [
    ['flower-2', 'Fiori', Flower2], ['sprout', 'Piante', Sprout], ['trees', 'Giardino', Trees], ['leaf', 'Foglie', Leaf],
    ['shovel', 'Orto', Shovel], ['flame', 'Camino', Flame], ['axe', 'Legna', Axe], ['car', 'Auto', Car], ['bike', 'Bici', Bike],
    ['snowflake', 'Neve', Snowflake], ['umbrella', 'Ombrello', Umbrella], ['footprints', 'Passeggiata', Footprints],
  ] },
  { name: 'Animali', color: AMBER, icons: [
    ['paw-print', 'Animali', PawPrint], ['dog', 'Cane', Dog], ['cat', 'Gatto', Cat], ['fish', 'Pesci', Fish], ['bird', 'Uccelli', Bird],
  ] },
  { name: 'Spesa e altro', color: CORAL, icons: [
    ['shopping-cart', 'Spesa', ShoppingCart], ['shopping-bag', 'Borse', ShoppingBag], ['package', 'Pacchi', Package], ['mail', 'Posta', Mail],
    ['receipt', 'Conti', Receipt], ['banknote', 'Soldi', Banknote], ['pill', 'Medicine', Pill], ['baby', 'Bimbi', Baby],
    ['book-open', 'Compiti', BookOpen], ['dumbbell', 'Sport', Dumbbell], ['calendar-check', 'Appuntamenti', CalendarCheck],
  ] },
]

const BY_KEY = new Map<string, { Icon: LucideIcon; color: string; label: string }>()
for (const g of ICON_GROUPS) for (const [k, label, Icon] of g.icons) BY_KEY.set(k, { Icon, color: g.color, label })

// faccende create prima della 0.1.5 con le emoji
const FROM_EMOJI: Record<string, string> = {
  '🧽': 'sparkles', '🍽️': 'utensils', '🧺': 'washing-machine', '🗑️': 'trash-2', '🧹': 'brush', '🛁': 'bath',
  '🪴': 'sprout', '🐾': 'paw-print', '🛒': 'shopping-cart', '🍳': 'cooking-pot', '🪟': 'app-window', '🛏️': 'bed-double',
}

export const DEFAULT_ICON = 'sparkles'

/** Chiave valida dell'icona (le vecchie emoji diventano la chiave corrispondente). */
export function iconKey(key: string): string {
  if (BY_KEY.has(key)) return key
  const k = FROM_EMOJI[key]
  return k && BY_KEY.has(k) ? k : DEFAULT_ICON
}

export function iconInfo(key: string) {
  return BY_KEY.get(key) ?? BY_KEY.get(FROM_EMOJI[key] ?? '') ?? BY_KEY.get(DEFAULT_ICON)!
}

export function ChoreIcon({ icon, size = 44 }: { icon: string; size?: number }) {
  const { Icon, color } = iconInfo(icon)
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <Icon style={{ width: size * 0.66, height: size * 0.66, color }} strokeWidth={1.7} />
    </span>
  )
}
