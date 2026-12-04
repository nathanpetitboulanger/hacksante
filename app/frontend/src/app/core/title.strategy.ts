import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { titleOf } from './brand';

/**
 * Sets "<page> · Relais" as the document title and exposes the page title so the
 * shell can announce route changes to screen readers (aria-live).
 */
@Injectable({ providedIn: 'root' })
export class RelaisTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  /** Title of the current page (without the brand). */
  readonly pageTitle = signal('');

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot) ?? '';
    this.pageTitle.set(page);
    this.title.setTitle(titleOf(page));
  }
}
