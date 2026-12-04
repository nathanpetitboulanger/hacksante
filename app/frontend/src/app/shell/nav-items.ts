export interface NavItem {
  path: string;
  label: string;
  icon: string;
  /** The raised centre button (Ça monte). */
  primary?: boolean;
}

/** The 5 destinations (SPEC §3.5), in bottom-bar order. */
export const NAV_ITEMS: NavItem[] = [
  { path: '/aujourdhui', label: 'Aujourd’hui', icon: 'sun' },
  { path: '/carte', label: 'Carte', icon: 'map' },
  { path: '/ca-monte', label: 'Ça monte', icon: 'hand-heart', primary: true },
  { path: '/entraide', label: 'Entraide', icon: 'users-round' },
  { path: '/suivi', label: 'Suivi', icon: 'book-heart' },
  { path: '/videos', label: 'Vidéos', icon: 'play' },
];

/** Establishment insights, shown only to the referent persona (rail + mobile header), outside the 5 tabs. */
export const TEAM_NAV_ITEM: NavItem = { path: '/equipe', label: 'L’équipe', icon: 'users' };

/** Route data understood by the shell. */
export interface ShellRouteData {
  /** Hide header and navigation (welcome). */
  chrome?: boolean;
  /** Full-screen flow: header with a close button, no tab bar / rail (Ça monte, Veille, Plan B). */
  immersive?: boolean;
  /** Theme for this page, set on <html data-theme>. */
  theme?: 'calm-dark';
}
