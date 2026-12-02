import { Component, DestroyRef, Optional, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

import { PortalIconsModule } from '../../../../../shared/components/portal-icons/portal-icons.module';
import { AuthService } from '../../../../../core/services/auth.service';
import { ClickOutsideDirective } from '../../../../../directives/click-outside.directive';
import { HeaderClockComponent } from '../../../../../shared/components/header-clock/header-clock.component';

@Component({
  selector: 'app-inventory-manager-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    PortalIconsModule,
    ClickOutsideDirective,
    HeaderClockComponent,
  ],
  templateUrl: './inventory-manager-layout.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: [
    '../../../../../shared/styles/role-portal-shell.css',
    './inventory-manager-layout.component.css',
  ],
})
export class InventoryManagerLayoutComponent {
  showUserMenu = false;

  // The product wizard has no nav item of its own, so creating or editing a
  // product must keep the Inventory item highlighted.
  private static readonly INVENTORY_SECTION = [
    '/inventory-manager/inventory',
    '/inventory-manager/product-wizard',
  ];

  private currentUrl: string;

  constructor(
    public authService: AuthService,
    private router: Router,
    @Optional() destroyRef?: DestroyRef,
  ) {
    this.currentUrl = this.router.url;
    let navigation$ = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    );
    if (destroyRef) {
      navigation$ = navigation$.pipe(takeUntilDestroyed(destroyRef));
    }
    navigation$.subscribe((event) => {
      this.currentUrl = event.urlAfterRedirects;
    });
  }

  get isInventorySectionActive(): boolean {
    const path = this.currentUrl.split('?')[0].split('#')[0];
    return InventoryManagerLayoutComponent.INVENTORY_SECTION.some(
      (route) => path === route || path.startsWith(`${route}/`),
    );
  }

  get userInitials(): string {
    const user = this.authService.getCurrentUser();
    if (!user) return 'U';
    const parts = user.fullName.trim().split(' ');
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : parts[0][0].toUpperCase();
  }

  get userName(): string {
    const user = this.authService.getCurrentUser();
    return user?.fullName || 'User';
  }

  get userEmail(): string {
    const user = this.authService.getCurrentUser();
    return user?.email || '';
  }

  toggleUserMenu(): void {
    this.showUserMenu = !this.showUserMenu;
  }

  closeUserMenu(): void {
    this.showUserMenu = false;
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
