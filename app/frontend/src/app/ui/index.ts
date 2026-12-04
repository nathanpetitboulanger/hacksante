// Relais design system (SPEC §7.4). Standalone, OnPush, signal inputs, tokens only.
// Import what you need, or the whole set: `imports: [...UI]`.
import { AiNoteComponent } from './ai-note.component';
import { AvatarComponent } from './avatar.component';
import { BannerComponent } from './banner.component';
import { BarListComponent } from './bar-list.component';
import { BreathComponent } from './breath.component';
import { ButtonComponent } from './button.component';
import { CardComponent } from './card.component';
import { ChipComponent } from './chip.component';
import { CountdownRingComponent } from './countdown-ring.component';
import { DayRibbonComponent } from './day-ribbon.component';
import { EmptyComponent } from './empty.component';
import { EvidenceComponent } from './evidence.component';
import { GaugeComponent } from './gauge.component';
import { HeatmapComponent } from './heatmap.component';
import { IconButtonComponent } from './icon-button.component';
import { IconComponent } from './icon.component';
import { LikeComponent } from './like.component';
import { PillComponent } from './pill.component';
import { ProgressDotsComponent } from './progress-dots.component';
import { ReadAloudComponent } from './read-aloud.component';
import { SegmentedComponent } from './segmented.component';
import { SheetComponent } from './sheet.component';
import { SkeletonComponent } from './skeleton.component';
import { StatComponent } from './stat.component';
import { ToastHostComponent } from './toast/toast.component';
import { WaveformComponent } from './waveform.component';

export {
  AiNoteComponent,
  AvatarComponent,
  BannerComponent,
  BarListComponent,
  BreathComponent,
  ButtonComponent,
  CardComponent,
  ChipComponent,
  CountdownRingComponent,
  DayRibbonComponent,
  EmptyComponent,
  EvidenceComponent,
  GaugeComponent,
  HeatmapComponent,
  IconButtonComponent,
  IconComponent,
  LikeComponent,
  PillComponent,
  ProgressDotsComponent,
  ReadAloudComponent,
  SegmentedComponent,
  SheetComponent,
  SkeletonComponent,
  StatComponent,
  ToastHostComponent,
  WaveformComponent,
};
export { avatarColors } from './avatar.component';
export type { BarItem } from './bar-list.component';
export type { SegmentOption } from './segmented.component';
export type { ButtonVariant, ButtonSize } from './button.component';
export type { ReadAloudVariant } from './read-aloud.component';
export { ToastService } from './toast/toast.service';
export type { Toast } from './toast/toast.service';
export { TONE_SOFT, TONE_SOLID, TONE_TEXT, TONE_ICON, levelTone } from './tone';

/** Every design-system component, for `imports: [...UI]`. */
export const UI = [
  AiNoteComponent,
  AvatarComponent,
  BannerComponent,
  BarListComponent,
  BreathComponent,
  ButtonComponent,
  CardComponent,
  ChipComponent,
  CountdownRingComponent,
  DayRibbonComponent,
  EmptyComponent,
  EvidenceComponent,
  GaugeComponent,
  HeatmapComponent,
  IconButtonComponent,
  IconComponent,
  LikeComponent,
  PillComponent,
  ProgressDotsComponent,
  ReadAloudComponent,
  SegmentedComponent,
  SheetComponent,
  SkeletonComponent,
  StatComponent,
  ToastHostComponent,
  WaveformComponent,
] as const;
