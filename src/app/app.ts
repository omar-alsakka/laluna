import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';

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

  constructor() {
    inject(ThemeService);
  }
}
