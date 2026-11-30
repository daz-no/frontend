import { Component, DestroyRef, OnInit, HostListener, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../../../environments/environment';
import { GlobalSearchService } from '../../services/global-search.service';

interface MaterialItem {
  inventoryId?: string;
  sku?: string;
  name: string;
  quantity: string;
}

interface MaterialCatalogItem {
  _id: string;
  name: string;
  sku: string;
  unit: string;
  available: number;
  unitCost: number;
}

interface MaterialRequest {
  id: string;
  materialRequestId: string;
  type: 'Installation' | 'Service' | 'Maintenance';
  customer: string;
  customerEmail: string;
  customerContactNo: string;
  date: string;
  location: string;
  status: 'Finance Approved' | 'New' | 'Pending Approval' | 'Pending' | 'Sent to IM';
  fulfillmentStatus: 'NOT_SENT' | 'PENDING' | 'RESERVED' | 'HANDED_OVER' | 'CANCELLED';
  statusVersion: number;
  items: MaterialItem[];
  serviceType?: string;
}

type RawMaterialRequest = {
  _id?: string;
  materialRequestId?: string;
  ticketId?: string | number;
  requestType?: 'Installation' | 'Service';
  customerName?: string;
  customerEmail?: string;
  customerContactNo?: string;
  location?: string;
  serviceDate?: string;
  serviceType?: string;
  serviceDescription?: string;
  createdAt?: string;
  status?: MaterialRequest['status'];
  fulfillmentStatus?: MaterialRequest['fulfillmentStatus'];
  statusVersion?: number;
  materials?: any[];
};

type TicketDropdownItem = {
  id: string;
  productType: string;
  serviceDescription: string;
  customerName?: string;
  customerEmail?: string;
  customerContactNo?: string;
  customerAddress?: string;
  isUnderWarranty?: boolean;
  isFreeOfCharge?: boolean;
  status?: string;
  materials?: Array<{ item?: string; quantity?: string }>;
  financeNotes?: string;
  location?: string;
  requestType?: 'Installation' | 'Service';
  serviceType?: string;
  siteDetails?: any;
};

import { PortalIconsModule } from '../../../../shared/components/portal-icons/portal-icons.module';

@Component({
  selector: 'app-main-technician-materials',
  standalone: true,
  imports: [CommonModule, FormsModule, PortalIconsModule],
  templateUrl: './main-technician-materials.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './main-technician-materials.component.css'})
export class MainTechnicianMaterialsComponent implements OnInit {
  searchQuery: string = '';
  statusFilter: 'All' | 'approved' | 'sent' | 'pending' | 'draft' = 'All';
  showCreateModal: boolean = false;
  showViewModal: boolean = false;
  newRequest = {
    ticketId: '',
    productType: '',
    description: '',
    items: [{ inventoryId: '', sku: '', name: '', quantity: '' }],
    notes: '',
    isUnderWarranty: false,
    isFreeOfCharge: false,
    customerName: '',
    customerEmail: '',
    customerContactNo: '',
    customerAddress: '',
    rejectedStatus: '',
    rejectionReason: '',
    serviceType: '',
    status: '',
    siteDetails: {} as any
  };

  get selectedTicket(): TicketDropdownItem | undefined {
    return this.dropdownTickets.find((ticket) => ticket.id === this.newRequest.ticketId);
  }

  get isInstallationTicketSelected(): boolean {
    return this.selectedTicket?.requestType === 'Installation';
  }

  get detailsFieldLabel(): string {
    return this.isInstallationTicketSelected ? 'Site Details' : 'Service Description';
  }

  requests: MaterialRequest[] = [];
  private apiRequests: MaterialRequest[] = [];
  private dropdownRequests: MaterialRequest[] = [];
  materialCatalog: MaterialCatalogItem[] = [];
  filteredRequests: MaterialRequest[] = [];
  selectedRequest: MaterialRequest | null = null;
  newStatusTicketIds: string[] = [];
  dropdownTickets: TicketDropdownItem[] = [];
  isLoading = false;
  isTicketDropdownLoading = false;
  error: string | null = null;

  private readonly apiUrl = `${environment.apiBaseUrl}/material-requests`;

  constructor(
    private http: HttpClient,
    private destroyRef: DestroyRef,
    private globalSearchService: GlobalSearchService
  ) {}

  activeDropdownIndex: number | null = null;
  materialSearchQuery: string = '';

  toggleDropdown(index: number) {
    if (this.activeDropdownIndex === index) {
      this.activeDropdownIndex = null;
    } else {
      this.activeDropdownIndex = index;
      this.materialSearchQuery = '';
    }
  }

  onSearchMaterial(event: Event) {
    const input = event.target as HTMLInputElement;
    this.materialSearchQuery = input.value.toLowerCase();
  }

  getFilteredCatalog() {
    if (!this.materialSearchQuery) {
      return this.materialCatalog;
    }
    return this.materialCatalog.filter(material => 
      material.name.toLowerCase().includes(this.materialSearchQuery) || 
      material.sku.toLowerCase().includes(this.materialSearchQuery)
    );
  }

  selectMaterial(item: any, materialId: string) {
    item.inventoryId = materialId;
    this.activeDropdownIndex = null;
    this.onMaterialSelection(item);
  }

  getMaterialName(inventoryId: string): string {
    const material = this.materialCatalog.find(m => m._id === inventoryId);
    return material ? `${material.name} (${material.sku})` : '';
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.custom-dropdown-container')) {
      this.activeDropdownIndex = null;
    }
  }

  ngOnInit(): void {
    this.globalSearchService.searchQuery$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((query) => {
        this.searchQuery = query;
        this.applyFilters();
      });

    // Load catalog first, then the requests
    this.loadMaterialCatalog();
  }

  loadMaterialCatalog(): void {
    this.http
      .get<{ success: boolean; data: MaterialCatalogItem[] }>(`${this.apiUrl}/catalog`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.materialCatalog = response.data || [];
          this.loadMaterialRequests();
          this.loadNewStatusTicketIds();
        },
        error: () => {
          this.error = 'The material catalog could not be loaded.';
          this.loadMaterialRequests();
          this.loadNewStatusTicketIds();
        },
      });
  }

  private formatDisplayDate(value?: string): string {
    if (!value) {
      return '';
    }

    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    return value;
  }

  private normalizeTicketId(ticketId?: string | number): string {
    const normalized = String(ticketId ?? '').trim();
    if (!normalized) {
      return '#N/A';
    }
    return normalized.startsWith('#') ? normalized : `#${normalized}`;
  }

  private mapApiMaterialRequest(item: RawMaterialRequest & { fullName?: string; customerId?: any }): MaterialRequest {
    return {
      id: this.normalizeTicketId(item.ticketId || item._id),
      materialRequestId: item.materialRequestId || String(item._id || item.ticketId || ''),
      // Show 'Maintenance' explicitly when the API indicates a maintenance service
      type: item.serviceType === 'Maintenance' ? 'Maintenance' : (item.requestType || 'Service'),
      customer: item.fullName || item.customerName || (item.customerId?.fullName || item.customerId?.name) || 'Unknown Customer',
      customerEmail: item.customerEmail || '-',
      customerContactNo: item.customerContactNo || '-',
      date: this.formatDisplayDate(item.serviceDate || item.createdAt),
      location: item.location || '-',
      status: item.status || 'New',
      fulfillmentStatus: item.fulfillmentStatus || 'NOT_SENT',
      statusVersion: item.statusVersion || 0,
        items: (item.materials || []).map((material) => {
          const catalogItem = this.materialCatalog.find(c => c._id === material.inventoryId);
          return {
            name: material.item || material.itemName || material.name || (catalogItem ? catalogItem.name : '-'),
            quantity: material.quantity || '-'
          };
        })
    };
  }

  private mergeRequests(): void {
    // Only add dropdown requests that don't already exist in the apiRequests list
    const combined = [...this.apiRequests];

    this.dropdownRequests.forEach(dr => {
      if (!combined.some(ar => ar.id === dr.id)) {
        combined.push(dr);
      }
    });

    // Sort combined by date descending
    combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    this.requests = combined;
    this.applyFilters();
  }

  loadMaterialRequests(): void {
    this.isLoading = true;
    this.error = null;

    this.http
      .get<{ success: boolean; data: RawMaterialRequest[] }>(`${this.apiUrl}/new-requests`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (response.success && response.data) {
            this.apiRequests = response.data.map((item) => this.mapApiMaterialRequest(item));
            this.mergeRequests();
          } else {
            this.error = 'Failed to load material requests';
            this.apiRequests = [];
            this.mergeRequests();
          }
          this.isLoading = false;
        },
        error: (err) => {
          console.error('Error loading material requests:', err);
          this.error = `Failed to load material requests: ${err.message || 'Unknown error'}`;
          this.apiRequests = [];
          this.mergeRequests();
          this.isLoading = false;
        }
      });
  }

  loadNewStatusTicketIds(): void {
    this.isTicketDropdownLoading = true;

    this.http
      .get<{ success: boolean; data: RawMaterialRequest[] }>(`${this.apiUrl}/dropdown-tickets`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const tickets = (response.data || [])
            .map((item: any) => ({
              id: this.normalizeTicketId(item.ticketId),
              requestType: item.requestType || 'Service',
              serviceType: item.serviceType || item.requestType || '',
              productType: (item.productType || '').trim(),
              serviceDescription: (item.serviceDescription || '').trim(),
              customerName: (item.customerName || '').trim(),
              customerEmail: (item.customerEmail || '').trim(),
              customerContactNo: (item.customerContactNo || '').trim(),
              customerAddress: (item.customerAddress || '').trim(),
              isUnderWarranty: item.isUnderWarranty || false,
              isFreeOfCharge: item.isFreeOfCharge || false,
              status: item.status || 'New',
              materials: item.materials || [],
              financeNotes: item.financeNotes || '',
              location: item.location || '',
              siteDetails: item.siteDetails || {}
            }))
            .filter((ticket) =>
              ticket.id !== '#N/A' &&
              (ticket.status === 'New' || ticket.status === 'Finance Rejected' || ticket.status === 'REJECTED')
            );

          this.dropdownTickets = tickets;
          this.dropdownRequests = tickets.map((ticket: any) => this.mapApiMaterialRequest({
            ...ticket,
            ticketId: ticket.id.replace('#', '')
          }));
          this.mergeRequests();

          const ids = tickets.map((ticket) => ticket.id);

          this.newStatusTicketIds = Array.from(new Set(ids));

          if (!this.newStatusTicketIds.includes(this.newRequest.ticketId)) {
            this.newRequest.ticketId = '';
            this.newRequest.productType = '';
            this.newRequest.description = '';
            this.newRequest.isUnderWarranty = false;
            this.newRequest.isFreeOfCharge = false;
            this.newRequest.customerName = '';
            this.newRequest.customerEmail = '';
            this.newRequest.customerContactNo = '';
            this.newRequest.customerAddress = '';
            this.newRequest.serviceType = '';
            this.newRequest.siteDetails = {};
          } else {
            this.syncDescriptionWithSelectedTicket(this.newRequest.ticketId);
          }

          this.isTicketDropdownLoading = false;
        },
        error: (err) => {
          console.error('Error loading New ticket IDs for dropdown:', err);

          // Fallback to currently loaded material requests if dropdown endpoint fails.
          this.newStatusTicketIds = Array.from(
            new Set(
              this.requests
                .filter((request) => request.status === 'New')
                .map((request) => request.id)
                .filter((id) => id && id !== '#N/A')
            )
          );
          this.dropdownTickets = [];

          if (!this.newStatusTicketIds.includes(this.newRequest.ticketId)) {
            this.newRequest.ticketId = '';
            this.newRequest.productType = '';
            this.newRequest.description = '';
            this.newRequest.isUnderWarranty = false;
            this.newRequest.isFreeOfCharge = false;
            this.newRequest.customerName = '';
            this.newRequest.customerEmail = '';
            this.newRequest.customerContactNo = '';
            this.newRequest.customerAddress = '';
            this.newRequest.serviceType = '';
            this.newRequest.siteDetails = {};
          } else {
            this.syncDescriptionWithSelectedTicket(this.newRequest.ticketId);
          }

          this.isTicketDropdownLoading = false;
        }
      });
  }

  onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchQuery = input.value;
    this.applyFilters();
  }

  clearFilters(): void {
    this.statusFilter = 'All';
    this.searchQuery = '';
    this.applyFilters();
  }

  applyFilters(): void {
    const normalized = this.searchQuery.toLowerCase();

    this.filteredRequests = this.requests.filter((request) => {
      const itemNames = request.items.map((item) => item.name.toLowerCase()).join(' ');
      const matchesSearch = !normalized || (
        request.id.toLowerCase().includes(normalized) ||
        request.type.toLowerCase().includes(normalized) ||
        request.customer.toLowerCase().includes(normalized) ||
        request.customerEmail.toLowerCase().includes(normalized) ||
        request.customerContactNo.toLowerCase().includes(normalized) ||
        request.location.toLowerCase().includes(normalized) ||
        request.status.toLowerCase().includes(normalized) ||
        request.date.toLowerCase().includes(normalized) ||
        itemNames.includes(normalized)
      );

      const requestStatusKey = this.getStatusFilterKey(request.status);
      const matchesStatus = this.statusFilter === 'All' || requestStatusKey === this.statusFilter;

      return matchesSearch && matchesStatus;
    });

    if (this.selectedRequest && !this.filteredRequests.some((request) => request.id === this.selectedRequest?.id)) {
      this.selectedRequest = null;
      this.showViewModal = false;
    }
  }

  selectRequest(request: MaterialRequest) {
    this.selectedRequest = request;
    this.showViewModal = true;
  }

  closeViewModal() {
    this.showViewModal = false;
    this.selectedRequest = null;
  }

  openCreateModal(): void {
    this.showCreateModal = true;
    this.loadNewStatusTicketIds();
    this.loadMaterialCatalog();
  }

  onTicketSelectionChange(ticketId: string): void {
    this.syncDescriptionWithSelectedTicket(ticketId);
  }

  private syncDescriptionWithSelectedTicket(ticketId: string): void {
    const selectedTicket = this.dropdownTickets.find((ticket) => ticket.id === ticketId);
    this.newRequest.productType = selectedTicket?.productType || '';
    this.newRequest.description = selectedTicket?.serviceDescription || '';
    this.newRequest.isUnderWarranty = selectedTicket?.isUnderWarranty || false;
    this.newRequest.isFreeOfCharge = selectedTicket?.isFreeOfCharge || false;
    this.newRequest.customerName = selectedTicket?.customerName || '';
    this.newRequest.customerEmail = selectedTicket?.customerEmail || '';
    this.newRequest.customerContactNo = selectedTicket?.customerContactNo || '';
    this.newRequest.customerAddress = selectedTicket?.customerAddress || '';
    this.newRequest.rejectedStatus = selectedTicket?.status || '';
    this.newRequest.rejectionReason = selectedTicket?.financeNotes || '';
    this.newRequest.serviceType = selectedTicket?.serviceType || '';
    this.newRequest.siteDetails = selectedTicket?.siteDetails || {};

    // Populate materials if they exist on the selected ticket (e.g. Finance Rejected or Company Initiated Maintenance default materials)
    if (selectedTicket?.materials && selectedTicket.materials.length > 0) {
      this.newRequest.items = selectedTicket.materials.map((material: any) => ({
        inventoryId: material.inventoryId || '',
        sku: material.sku || '',
        name: material.item || '',
        quantity: material.quantity || ''
      }));
    } else {
      // Reset to empty for new requests
      this.newRequest.items = [{ inventoryId: '', sku: '', name: '', quantity: '' }];
    }
  }

  private resetCreateForm(): void {
    this.newRequest = {
      ticketId: '',
      productType: '',
      description: '',
      items: [{ inventoryId: '', sku: '', name: '', quantity: '' }],
      notes: '',
      isUnderWarranty: false,
      isFreeOfCharge: false,
      customerName: '',
      customerEmail: '',
      customerContactNo: '',
      customerAddress: '',
      rejectedStatus: '',
      rejectionReason: '',
      serviceType: '',
      status: '',
      siteDetails: {}
    };
  }

  addItem() {
    this.newRequest.items.push({ inventoryId: '', sku: '', name: '', quantity: '' });
  }

  onMaterialSelection(item: MaterialItem): void {
    const selected = this.materialCatalog.find(material => material._id === item.inventoryId);
    item.name = selected?.name || '';
    item.sku = selected?.sku || '';
  }

  removeItem(index: number) {
    this.newRequest.items.splice(index, 1);
  }

  submitToFinance(): void {
    const normalizedTicketId = this.newRequest.ticketId.replace(/^#/, '');
    const selectedTicket = this.dropdownTickets.find((ticket) => ticket.id === this.newRequest.ticketId);
    const materials = this.newRequest.items
      .map((item) => {
        const catalogItem = this.materialCatalog.find(c => c._id === item.inventoryId);
        return {
          inventoryId: item.inventoryId,
          item: catalogItem ? catalogItem.name : item.name,
          quantity: Number(item.quantity)
        };
      })
      .filter((item) => item.inventoryId && Number.isInteger(item.quantity) && item.quantity > 0);

    if (!normalizedTicketId) {
      this.error = 'Please select a service ticket.';
      return;
    }

    if (materials.length === 0) {
      this.error = 'Please add at least one material item with quantity.';
      return;
    }

    this.error = null;

    this.http
      .post<{ success: boolean; message?: string; error?: string }>(`${this.apiUrl}/submit-to-finance-custom`, {
        newRequestId: normalizedTicketId,
        ticketId: normalizedTicketId,
        customerName: this.newRequest.customerName,
        customerEmail: this.newRequest.customerEmail,
        customerContactNo: this.newRequest.customerContactNo,
        customerAddress: this.newRequest.customerAddress,
        materials,
        financeNotes: this.newRequest.notes,
        isUnderWarranty: this.newRequest.isUnderWarranty,
        isFreeOfCharge: this.newRequest.isFreeOfCharge
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!response.success) {
            this.error = response.error || response.message || 'Failed to submit material request.';
            return;
          }

          this.showCreateModal = false;
          this.resetCreateForm();

          // Refresh both datasets so NewRequest disappears and a Pending material request appears.
          this.loadMaterialRequests();
          this.loadNewStatusTicketIds();
        },
        error: (err) => {
          console.error('Error submitting material request to finance:', err);
          this.error = `Failed to submit to finance: ${err.message || 'Unknown error'}`;
        }
      });
  }

  submitToIMDirectly(): void {
    const normalizedTicketId = this.newRequest.ticketId.replace(/^#/, '');
    const materials = this.newRequest.items
      .map((item) => {
        const catalogItem = this.materialCatalog.find(c => c._id === item.inventoryId);
        return {
          inventoryId: item.inventoryId,
          item: catalogItem ? catalogItem.name : item.name,
          quantity: Number(item.quantity)
        };
      })
      .filter((item) => item.inventoryId && Number.isInteger(item.quantity) && item.quantity > 0);

    if (!normalizedTicketId) {
      this.error = 'Please select a service ticket.';
      return;
    }

    if (materials.length === 0) {
      this.error = 'Please add at least one material item with quantity.';
      return;
    }

    this.error = null;

    const inventoryManagerData = {
      serviceRequestId: normalizedTicketId,
      customerName: this.newRequest.customerName,
      customerEmail: this.newRequest.customerEmail,
      customerContactNo: this.newRequest.customerContactNo,
      location: this.newRequest.customerAddress,
      materials: materials,
      isUnderWarranty: this.newRequest.isUnderWarranty,
      isFreeOfCharge: this.newRequest.isFreeOfCharge,
    };

    this.http
      .patch<{ success: boolean; message?: string; error?: string }>(`${this.apiUrl}/${encodeURIComponent(normalizedTicketId)}/send-to-im-custom`, inventoryManagerData)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!response.success) {
            this.error = response.error || response.message || 'Failed to send material request to IM.';
            return;
          }

          this.showCreateModal = false;
          this.resetCreateForm();

          this.loadMaterialRequests();
          this.loadNewStatusTicketIds();
        },
        error: (err) => {
          console.error('Error sending material request to IM:', err);
          this.error = `Failed to send to IM: ${err.message || 'Unknown error'}`;
        }
      });
  }

  sendToInventoryManager(): void {
    if (!this.selectedRequest || this.selectedRequest.status !== 'Finance Approved') {
      return;
    }

    const ticketId = this.selectedRequest.id.replace(/^#/, '');
    const materialRequestId = this.selectedRequest.materialRequestId || ticketId;

    // Prepare the data to send to inventory manager
    const inventoryManagerData = {
      serviceRequestId: ticketId,
      customerName: this.selectedRequest.customer,
      customerEmail: this.selectedRequest.customerEmail,
      customerContactNo: this.selectedRequest.customerContactNo,
      location: this.selectedRequest.location,
      materials: this.selectedRequest.items.map((item) => ({
        item: item.name,
        quantity: item.quantity
      })),
      statusVersion: this.selectedRequest.statusVersion,
    };

    this.http
      .patch<{ success: boolean }>(`${this.apiUrl}/${encodeURIComponent(materialRequestId)}/send-to-im-custom`, inventoryManagerData)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!response.success) {
            return;
          }

          this.requests = this.requests.map((request) =>
            request.id === this.selectedRequest?.id
              ? { ...request, status: 'Sent to IM', fulfillmentStatus: 'PENDING' }
              : request
          );
          this.applyFilters();
        },
        error: (err) => {
          console.error('Error sending request to inventory manager:', err);
          this.error = `Failed to send request to Inventory Manager: ${err.message || 'Unknown error'}`;
        }
      });
  }

  getCountByStatus(statuses: MaterialRequest['status'][]): number {
    return this.requests.filter((request) => statuses.includes(request.status)).length;
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Finance Approved': return 'approved';
      case 'New': return 'draft';
      case 'Pending':
      case 'Pending Approval': return 'pending';
      case 'Sent to IM': return 'im';
      default: return '';
    }
  }

  private getStatusFilterKey(status: MaterialRequest['status']): 'approved' | 'draft' | 'pending' | 'sent' {
    switch (status) {
      case 'Finance Approved':
        return 'approved';
      case 'New':
        return 'draft';
      case 'Pending':
      case 'Pending Approval':
        return 'pending';
      case 'Sent to IM':
        return 'sent';
    }
  }
}

