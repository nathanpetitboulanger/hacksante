import { APP_INITIALIZER, ApplicationConfig, importProvidersFrom, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { routes } from './app.routes';
import { MetaStore } from './core/meta.store';
import { prefersReducedMotion } from './core/motion';
import { personaInterceptor } from './core/persona.interceptor';
import { RelaisTitleStrategy } from './core/title.strategy';
import { typographyInterceptor } from './core/typography.interceptor';
import { APP_ICONS } from './ui/icons';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition }) => {
          if (prefersReducedMotion()) {
            // A skipped transition rejects `ready`; swallow it so it is not an uncaught error.
            transition.ready.catch(() => undefined);
            transition.skipTransition();
          }
        },
      }),
    ),
    provideHttpClient(withFetch(), withInterceptors([personaInterceptor, typographyInterceptor])),
    provideAnimations(),
    importProvidersFrom(LucideAngularModule.pick(APP_ICONS)),
    { provide: TitleStrategy, useClass: RelaisTitleStrategy },
    // Reference data + demo clock; non-blocking so the first paint never waits on the API.
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [MetaStore],
      useFactory: (meta: MetaStore) => () => {
        void meta.load();
      },
    },
  ],
};
