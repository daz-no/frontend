import { Component, HostListener, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomerDashboardService, DashboardData, DashboardOrder } from '../../services/customer-dashboard.service';
import { TrackOrderModalComponent } from '../../../../components/modals/track-order-modal/track-order-modal.component';
import { RequestServiceModalComponent } from '../../../../components/modals/request-service-modal/request-service-modal.component';
import { InquiryModalComponent } from '../../../../components/modals/inquiry-modal/inquiry-modal.component';
import { FeedbackModalComponent } from '../../../../components/modals/feedback-modal/feedback-modal.component';
import { ServiceRequestsListModalComponent } from '../../../../components/modals/service-requests-list-modal/service-requests-list-modal.component';
import { PortalIconsModule } from '../../../../shared/components/portal-icons/portal-icons.module';

@Component({
  selector: 'app-customer-dashboard-home',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TrackOrderModalComponent,
    RequestServiceModalComponent,
    InquiryModalComponent,
    FeedbackModalComponent,
    ServiceRequestsListModalComponent,
    PortalIconsModule
  ],
  templateUrl: './customer-dashboard-home.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './customer-dashboard-home.component.css'
})
export class CustomerDashboardHomeComponent implements OnInit {
  data: DashboardData | null = null;
  loading = true;
  error: string | null = null;

  // Modals
  showTrackOrder = false;
  showRequestService = false;
  showInquiry = false;
  showInquiryList = false;
  showFeedback = false;
  showServiceRequestsList = false;

  // Which panel dropdown is open: 'sr' | 'iq' | 'tp' | 'ro' | 'pp' | 'rp' | 'comp' | null
  openDropdown: 'sr' | 'iq' | 'tp' | 'ro' | 'pp' | 'rp' | 'comp' | null = null;

  // Filter mode for orders
  searchQuery = '';
  filterMode: 'all' | 'completed' | 'pending' | 'returned' | 'rejected' | null = null;
  showFilteredOrders = false;
  orderHistoryPage = 1;
  readonly orderHistoryPageSize = 5;

  constructor(private dashboardService: CustomerDashboardService) {}

  ngOnInit(): void {
    this.dashboardService.getDashboard().subscribe({
      next: (data) => { this.data = data; this.loading = false; },
      error: (err) => { this.error = err.error?.message || 'Failed to load dashboard data'; this.loading = false; }
    });
  }

  toggleDropdown(panel: 'sr' | 'iq' | 'tp' | 'ro' | 'pp' | 'rp' | 'comp', event: MouseEvent): void {
    event.stopPropagation();
    this.openDropdown = this.openDropdown === panel ? null : panel;
  }

  @HostListener('document:click')
  closeDropdowns(): void {
    this.openDropdown = null;
  }

  onMenuItemClick(action: string, category: string): void {
    this.openDropdown = null;

    // Route based on specific action and category
    switch(category) {
      case 'tp': // Total Purchases
        if (action === 'view-details') {
          this.filterMode = 'all';
          this.showFilteredOrders = true;
        } else if (action === 'export') {
          this.exportOrdersCsv();
        }
        break;

      case 'ro': // Return Orders
        if (action === 'view-details') {
          this.filterMode = 'returned';
          this.showFilteredOrders = true;
        } else if (action === 'contact-support') {
          this.showInquiry = true;
        }
        break;

      case 'pp': // Pending Payment
        if (action === 'pay-now') {
          this.filterMode = 'pending';
          this.showFilteredOrders = true;
        }
        break;

      case 'rp': // Rejected Payment
        if (action === 'retry-payment') {
          this.filterMode = 'rejected';
          this.showFilteredOrders = true;
        } else if (action === 'contact-support') {
          this.showInquiry = true;
        }
        break;

      case 'comp': // Completed
        if (action === 'view-orders') {
          this.filterMode = 'completed';
          this.showFilteredOrders = true;
        } else if (action === 'leave-review') {
          this.showFeedback = true;
        }
        break;
    }
  }

  closeFilteredOrders(): void {
    this.showFilteredOrders = false;
    this.filterMode = null;
  }

  openServiceRequestHistory(): void {
    this.showRequestService = false;
    this.showServiceRequestsList = true;
  }

  get orders(): DashboardOrder[] {
    const all = this.data?.orders ?? [];
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((order) =>
      order.itemName?.toLowerCase().includes(q)
      || order.status?.toLowerCase().includes(q)
      || String(order.amount ?? '').includes(q),
    );
  }

  onSearchChange(): void {
    this.orderHistoryPage = 1;
  }

  private exportOrdersCsv(): void {
    const rows = this.data?.orders ?? [];
    const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['Item Name', 'Date', 'Amount (LKR)', 'Status'].map(escape).join(',');
    const body = rows.map((o) => [
      o.itemName,
      this.formatDate(o.date),
      Number(o.amount ?? 0).toFixed(2),
      o.status,
    ].map(escape).join(','));
    const csv = [header, ...body].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'airlux-orders.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  get pagedOrders(): DashboardOrder[] {
    const start = (this.orderHistoryPage - 1) * this.orderHistoryPageSize;
    return this.orders.slice(start, start + this.orderHistoryPageSize);
  }

  get orderHistoryPageCount(): number {
    return Math.max(1, Math.ceil(this.orders.length / this.orderHistoryPageSize));
  }

  get orderHistoryPageEnd(): number {
    return Math.min(this.orderHistoryPage * this.orderHistoryPageSize, this.orders.length);
  }

  goToOrderHistoryPage(page: number): void {
    this.orderHistoryPage = Math.min(Math.max(page, 1), this.orderHistoryPageCount);
  }

  getFilteredOrders(): DashboardOrder[] {
    if (!this.filterMode || this.filterMode === 'all') {
      return this.orders;
    }

    // Handle special cases
    if (this.filterMode === 'rejected') {
      return this.orders.filter(order => order.status === 'Rejected');
    }

    return this.orders.filter(order =>
      order.status.toLowerCase() === this.filterMode?.toLowerCase()
    );
  }

  formatAmount(amount: number): string {
    return `LKR ${amount.toFixed(2)}`;
  }

  formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  pad(n: number): string {
    return n.toString().padStart(2, '0');
  }
}
