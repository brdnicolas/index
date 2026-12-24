import Link from 'next/link'
import { Scramble } from '../../components/Scramble'
import styles from './BrainHotspot.module.scss'

// An anatomy-plate annotation pinned on my forehead: the way into /brain.
export const BrainHotspot = () => (
  <Link href="/brain" className={styles.hotspot} data-cursor="Enter at your own risk">
    <span className={styles.label}>
      <span className={styles.eyebrow}>nicolas.brain</span>
      <Scramble text="Step inside →" className={styles.text} />
    </span>
    <span className={styles.line} aria-hidden="true" />
    <span className={styles.dot} aria-hidden="true" />
  </Link>
)
