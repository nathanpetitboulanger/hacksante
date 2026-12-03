// Shapes follow docs/02-technical.md §4 field names. Fields the backend may omit are optional.

// Aligned with the guidance engine (frontend/src/engine/guidance.ts).
export type AgeBand = '4-6' | '7-10' | '11-14' | '15-18';
export type Setting = 'transport' | 'home' | 'institution' | 'camp' | 'outdoor';
export type Vigilance = 'green' | 'orange' | 'red';
export type Audience = 'transport' | 'replacement' | 'camp' | 'family';
export type Role = 'admin' | 'referent' | 'staff' | 'family' | 'guest';

export interface Membership {
  space_id: string;
  role: Role;
  space?: Space;
  space_name?: string;
}

export interface User {
  id: string;
  identifier: string;
  display_name: string;
  role_hint?: string;
  memberships?: Membership[];
}

export interface Space {
  id: string;
  name: string;
  kind: 'demo_template' | 'demo_sandbox' | 'structure' | 'family';
  is_fictional?: boolean;
  role?: Role;
  created_at?: string;
}

export interface ContextNote {
  id?: string;
  child_id?: string;
  level: Vigilance;
  tags: string[];
  free_text?: string | null;
  created_at?: string;
  expires_at?: string;
}

export interface Child {
  id: string;
  space_id: string;
  first_name: string;
  last_initial?: string;
  birth_date?: string | null;
  age?: number | null;
  age_band?: AgeBand;
  dev_age_note?: string | null;
  communication_mode?: 'verbal' | 'few_words' | 'non_verbal' | 'pictos';
  diagnosis_note?: string | null;
  context?: ContextNote | null;
  context_level?: Vigilance | null;
  card_status?: 'draft' | 'validated' | null;
  has_validated_card?: boolean;
  avatar?: string | null;
  display_name?: string;
}

/** Card list items may be plain strings or keyed objects. */
export type CardItem =
  | string
  | {
      key?: string;
      text?: string;
      label?: string;
      icon?: string;
      tags?: string[];
      helped?: number;
      tried?: number;
      stats?: { tried?: number; helped?: number };
    };

export interface Bulle {
  url?: string;
  label?: string;
  object?: string;
  topic?: string;
  duration_min?: number;
}

export interface CardContent {
  how_to_talk?: string;
  link_signal?: string;
  signs?: CardItem[];
  soothers?: CardItem[];
  avoid?: CardItem[];
  bulle?: Bulle | null;
  triggers?: CardItem[];
  in_my_words?: string;
  routines?: string;
  team_notes?: string;
}

export interface StrategyStat {
  strategy_key: string;
  tried: number;
  helped: number;
}

export interface Card {
  id: string;
  child_id: string;
  version?: number;
  status: 'draft' | 'validated';
  validated_by?: string | null;
  validated_by_name?: string | null;
  validated_at?: string | null;
  content: CardContent;
  audience?: string;
  stats?: StrategyStat[];
  child?: Child;
  context?: ContextNote | null;
  who_to_call?: { oncall?: OncallNow | null };
}

export interface OncallNow {
  name: string;
  phone: string;
  is_fallback?: boolean;
}

export interface PassCreated {
  id?: string;
  token: string;
  url?: string;
  expires_at: string;
}

export interface PassInfo {
  id: string;
  token?: string;
  audience: Audience;
  child_ids: string[];
  expires_at: string;
  revoked_at?: string | null;
  redeemed_by?: string | null;
  redeemed_at?: string | null;
}

export interface PassPreview {
  children?: { first_name: string; last_initial?: string }[];
  child_names?: string[];
  issuer?: string;
  issuer_name?: string;
  audience?: Audience;
  expires_at?: string;
  valid?: boolean;
}

export interface PassRedeemed {
  space_id?: string;
  child_ids?: string[];
}

export interface GuidanceCard {
  id?: string;
  key: string;
  text: string;
  subline?: string;
  icon?: string;
  levels?: string[];
  lien?: string[];
  age_bands?: string[];
  settings?: string[];
  tags?: string[];
  conflicts_with?: string[];
  source?: string;
  source_ref?: string;
  status?: string;
  weight?: number;
}

export interface Incident {
  id: string;
  child_id: string;
  occurred_at: string;
  setting?: string;
  duration_min?: number;
  intensity?: number;
  outcome?: 'deescalated' | 'tipped' | 'unknown';
  triggers?: string[];
  signs?: string[];
  strategies?: { key: string; helped: boolean }[];
  narrative?: string;
  source?: 'import' | 'debrief';
}

export interface Tip {
  id: string;
  text: string;
  author_badge?: string;
  age_bands?: string[];
  settings?: string[];
  levels?: string[];
  source_url?: string | null;
  status?: 'pending' | 'validated';
  helped_count?: number;
}

export interface Insights {
  heatmap?: { weekday: number; hour: number; count: number }[];
  by_setting?: Record<string, number> | { setting: string; count: number }[];
  by_trigger?: Record<string, number> | { trigger: string; count: number }[];
  before_tipping_rate?: number;
  strategy_effect?: { key: string; label?: string; n: number; rate: number }[];
  stale_cards?: { child_id: string; first_name?: string; reason?: string }[];
  wellbeing_trend?: { period?: string; week?: string; avg: number }[];
}
