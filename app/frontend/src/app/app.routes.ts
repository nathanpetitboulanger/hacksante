import { Routes } from '@angular/router';
import { landingRedirect, sessionGuard } from './core/session.guard';
import { ShellRouteData } from './shell/nav-items';
import { referentGuard } from './features/team/team.guard';

// Orchestrator-owned after T0 (SPEC §8.1). French paths (SPEC §3.5), lazy pages.
// Route data: { chrome: false } hides the shell chrome, { immersive: true } is a full-screen
// flow (no tab bar), { theme: 'calm-dark' } switches <html data-theme>.

const calmDark: ShellRouteData = { immersive: true, theme: 'calm-dark' };

export const routes: Routes = [
  {
    path: 'bienvenue',
    title: 'Bienvenue',
    data: { chrome: false } satisfies ShellRouteData,
    loadComponent: () => import('./features/welcome/welcome.page').then((m) => m.WelcomePage),
  },
  // Default: /aujourdhui with a session, else /bienvenue.
  { path: '', pathMatch: 'full', canActivate: [landingRedirect], children: [] },
  {
    path: '',
    canActivateChild: [sessionGuard],
    children: [
      {
        path: 'aujourdhui',
        title: 'Aujourd’hui',
        loadComponent: () => import('./features/today/today.page').then((m) => m.TodayPage),
      },
      {
        path: 'retour-du-soir',
        title: 'Retour du soir',
        data: { immersive: true } satisfies ShellRouteData,
        loadComponent: () => import('./features/feedback/feedback.page').then((m) => m.FeedbackPage),
      },
      {
        path: 'carte',
        title: 'Carte',
        loadComponent: () => import('./features/map/map.page').then((m) => m.MapPage),
      },
      {
        path: 'ca-monte',
        data: calmDark,
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Ça monte',
            loadComponent: () => import('./features/rising/rising.page').then((m) => m.RisingPage),
          },
          {
            path: 'plan-b',
            title: 'Plan B',
            loadComponent: () => import('./features/rising/plan-b.page').then((m) => m.PlanBPage),
          },
          {
            path: 'apres',
            title: 'Après',
            loadComponent: () => import('./features/rising/after.page').then((m) => m.AfterPage),
          },
        ],
      },
      {
        path: 'veille',
        title: 'Veille',
        data: calmDark,
        loadComponent: () => import('./features/watch/watch.page').then((m) => m.WatchPage),
      },
      {
        // ?onglet=resume|histoire|rythme|memoire|dossier
        path: 'suivi',
        title: 'Suivi',
        loadComponent: () => import('./features/follow/follow.page').then((m) => m.FollowPage),
      },
      {
        path: 'entraide',
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Entraide',
            loadComponent: () => import('./features/forum/forum.page').then((m) => m.ForumPage),
          },
          {
            path: 'nouveau',
            title: 'Nouvelle question',
            loadComponent: () => import('./features/forum/compose.page').then((m) => m.ComposePage),
          },
          {
            path: ':id',
            title: 'Échange',
            loadComponent: () => import('./features/forum/post.page').then((m) => m.PostPage),
          },
        ],
      },
      {
        path: 'videos',
        title: 'Vidéos',
        loadComponent: () => import('./features/videos/videos.page').then((m) => m.VideosPage),
      },
      {
        // Establishment insights, referent persona only (P2-1).
        path: 'equipe',
        title: 'L’équipe',
        canActivate: [referentGuard],
        loadComponent: () => import('./features/team/team.page').then((m) => m.TeamPage),
      },
      {
        path: 'enfants',
        title: 'Enfants',
        loadComponent: () => import('./features/children/children.page').then((m) => m.ChildrenPage),
      },
      {
        path: 'reglages',
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Réglages',
            loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
          },
          {
            path: 'confidentialite',
            title: 'Confidentialité',
            loadComponent: () => import('./features/settings/privacy.page').then((m) => m.PrivacyPage),
          },
        ],
      },
    ],
  },
  {
    // Hidden design-system gallery for review (F1 owns its content). No session needed.
    path: 'ui',
    title: 'Composants',
    loadComponent: () => import('./ui/gallery/ui-gallery.page').then((m) => m.UiGalleryPage),
  },
  { path: '**', canActivate: [landingRedirect], children: [] },
];
