import { Component, inject, signal } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';

import { Navbar } from './components/navbar/navbar';
import { Footer } from './components/footer/footer';
import { AppearanceSidebar } from './components/appearance-sidebar/appearance-sidebar';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  imports: [Navbar, Footer, RouterOutlet, AppearanceSidebar],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('laluna-coffe');
  protected readonly isAdminRoute = toSignal(inject(Router).events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map((event) => event.urlAfterRedirects.startsWith('/admin')),
    startWith(inject(Router).url.startsWith('/admin'))
  ), { initialValue: false });

  constructor() {
    inject(ThemeService);
  }
}
