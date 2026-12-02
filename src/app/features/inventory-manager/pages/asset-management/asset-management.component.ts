import { Component, DestroyRef, HostListener, OnInit, Optional, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../../core/services/api.service';
import { TtlCacheService } from '../../../../core/services/ttl-cache.service';
import { forkJoin } from 'rxjs';
import { isLoanOverdue } from '../../services/inventory-domain';
import { PortalIconsModule } from '../../../../shared/components/portal-icons/portal-icons.module';
import { DatetimePickerComponent } from '../../components/datetime-picker/datetime-picker.component';
import { ConfirmService } from '../../../../services/confirm.service';
import { confirmDiscard } from '../../../../core/services/unsaved-changes';

interface ActiveLoan {
  _id?: string;
  id?: string;
  toolId: string;
  serializedAssetId?: string | { _id: string; serialNumber: string; status: string };
  toolName: string;
  assetTag: string;
  technicianId: string;
  technicianName: string;
  checkedOutAt: string;
  dueDate: string;
  status?: 'On Time' | 'Overdue';
}

interface ReturnLog {
  toolName: string;
  assetTag: string;
  technicianName: string;
  checkedOutAt: string;
  returnedAt: string;
  condition?: 'good' | 'damaged' | 'incomplete';
}

type ReturnCondition = 'good' | 'damaged' | 'incomplete';

@Component({
  selector: 'app-asset-management',
  standalone: true,
  imports: [CommonModule, FormsModule, PortalIconsModule, DatetimePickerComponent],
  templateUrl: './asset-management.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./asset-management.component.css'],
})
export class AssetManagementDashboardComponent implements OnInit {
  activeTab: 'loans' | 'logs' = 'loans';
  searchQuery: string = '';

  technicians: any[] = [];
  tools: any[] = [];
  loans: ActiveLoan[] = [];
  returnLogs: ReturnLog[] = [];

  // Form states
  selectedTechnicianId: string = '';
  selectedToolId: string = '';
  selectedAssetTag: string = '';
  dueDate: string = '';
  dueTime: string = '17:00';
  validationMessage = '';
  loading = true;
  loadError = '';
  checkingOut = false;
  returningIds = new Set<string>();
  returnConditions: Record<string, ReturnCondition> = {};
  showReturnModal = false;
  activeReturnLoan: ActiveLoan | null = null;
  returnCondition: ReturnCondition = 'good';
  returnNotes = '';
  modalError = '';

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.showReturnModal && !this.isReturningActiveLoan) {
      this.closeReturnModal();
    }
  }

  get isReturningActiveLoan(): boolean {
    return !!this.activeReturnLoan?._id && this.returningIds.has(this.activeReturnLoan._id);
  }

  get isNotesRequired(): boolean {
    return this.returnCondition !== 'good';
  }

  get isConfirmDisabled(): boolean {
    if (!this.activeReturnLoan?._id) return true;
    if (this.isReturningActiveLoan) return true;
    if (this.isNotesRequired && !this.returnNotes.trim()) return true;
    return false;
  }

  setActiveTab(tab: 'loans' | 'logs') {
    this.activeTab = tab;
  }

  get filteredLoans() {
    const query = (this.searchQuery || '').toLowerCase().trim();
    if (!query) return this.loans;
    return this.loans.filter(
      (l) =>
        l.toolName?.toLowerCase().includes(query) ||
        l.assetTag?.toLowerCase().includes(query) ||
        l.technicianName?.toLowerCase().includes(query),
    );
  }

  get filteredReturnLogs() {
    const query = (this.searchQuery || '').toLowerCase().trim();
    if (!query) return this.returnLogs;
    return this.returnLogs.filter(
      (l) =>
        l.toolName?.toLowerCase().includes(query) ||
        l.assetTag?.toLowerCase().includes(query) ||
        l.technicianName?.toLowerCase().includes(query),
    );
  }

  constructor(
    private apiService: ApiService,
    private confirmService: ConfirmService,
    @Optional() private route?: ActivatedRoute,
    @Optional() private ttlCache?: TtlCacheService,
    @Optional() private destroyRef?: DestroyRef,
  ) {}

  ngOnInit() {
    this.route?.queryParams.subscribe((params) => {
      if (params['tab'] === 'logs') {
        this.activeTab = 'logs';
      }
    });
    this.fetchData();
  }

  fetchData(options: { force?: boolean } = {}) {
    if (!this.loans.length && !this.tools.length && !this.technicians.length) {
      this.loading = true;
    }
    this.loadError = '';

    const reqTechnicians$ = this.ttlCache
      ? (options.force
          ? this.ttlCache.force('inventory:technicians', 30_000, () => this.apiService.get<any[]>('/inventory/technicians'))
          : this.ttlCache.observe('inventory:technicians', 30_000, () => this.apiService.get<any[]>('/inventory/technicians')))
      : this.apiService.get<any[]>('/inventory/technicians');

    const reqTools$ = this.ttlCache
      ? (options.force
          ? this.ttlCache.force('inventory:available-tools', 30_000, () => this.apiService.get<any[]>('/inventory/available-tools'))
          : this.ttlCache.observe('inventory:available-tools', 30_000, () => this.apiService.get<any[]>('/inventory/available-tools')))
      : this.apiService.get<any[]>('/inventory/available-tools');

    const reqLoans$ = this.ttlCache
      ? (options.force
          ? this.ttlCache.force('inventory:asset-loans', 30_000, () => this.apiService.get<ActiveLoan[]>('/inventory/asset-loans'))
          : this.ttlCache.observe('inventory:asset-loans', 30_000, () => this.apiService.get<ActiveLoan[]>('/inventory/asset-loans')))
      : this.apiService.get<ActiveLoan[]>('/inventory/asset-loans');

    const reqLogs$ = this.ttlCache
      ? (options.force
          ? this.ttlCache.force('inventory:asset-return-logs', 30_000, () => this.apiService.get<ReturnLog[]>('/inventory/asset-return-logs'))
          : this.ttlCache.observe('inventory:asset-return-logs', 30_000, () => this.apiService.get<ReturnLog[]>('/inventory/asset-return-logs')))
      : this.apiService.get<ReturnLog[]>('/inventory/asset-return-logs');

    const joined$ = forkJoin({
      technicians: reqTechnicians$,
      tools: reqTools$,
      loans: reqLoans$,
      returnLogs: reqLogs$,
    });

    const sub$ = this.destroyRef ? joined$.pipe(takeUntilDestroyed(this.destroyRef)) : joined$;
    sub$.subscribe({
      next: ({ technicians, tools, loans, returnLogs }) => {
        this.technicians = technicians;
        this.tools = tools;
        this.loans = this.withLoanStatus(loans);
        this.returnLogs = returnLogs;
        this.loading = false;
      },
      error: () => {
        this.loadError = 'Tool lending data could not be loaded. No partial data has been shown.';
        this.loading = false;
      },
    });
  }

  fetchAvailableTools(options: { force?: boolean } = {}) {
    const fetch = () => this.apiService.get<any[]>('/inventory/available-tools');
    const req$ = this.ttlCache
      ? (options.force ? this.ttlCache.force('inventory:available-tools', 30_000, fetch) : this.ttlCache.observe('inventory:available-tools', 30_000, fetch))
      : fetch();
    const sub$ = this.destroyRef ? req$.pipe(takeUntilDestroyed(this.destroyRef)) : req$;
    sub$.subscribe({
      next: (data) => this.tools = data,
      error: () => this.validationMessage = 'Available tools could not be refreshed.',
    });
  }

  get selectedToolAssetTags(): string[] {
    return this.tools.find((tool) => tool._id === this.selectedToolId)?.availableSerialNumbers || [];
  }

  onToolSelected(): void {
    this.selectedAssetTag = '';
  }

  fetchLoans(options: { force?: boolean } = {}) {
    const fetch = () => this.apiService.get<ActiveLoan[]>('/inventory/asset-loans');
    const req$ = this.ttlCache
      ? (options.force ? this.ttlCache.force('inventory:asset-loans', 30_000, fetch) : this.ttlCache.observe('inventory:asset-loans', 30_000, fetch))
      : fetch();
    const sub$ = this.destroyRef ? req$.pipe(takeUntilDestroyed(this.destroyRef)) : req$;
    sub$.subscribe({
      next: (data) => this.loans = this.withLoanStatus(data),
      error: () => this.validationMessage = 'The loan list could not be refreshed.',
    });
  }

  fetchReturnLogs(options: { force?: boolean } = {}) {
    const fetch = () => this.apiService.get<ReturnLog[]>('/inventory/asset-return-logs');
    const req$ = this.ttlCache
      ? (options.force ? this.ttlCache.force('inventory:asset-return-logs', 30_000, fetch) : this.ttlCache.observe('inventory:asset-return-logs', 30_000, fetch))
      : fetch();
    const sub$ = this.destroyRef ? req$.pipe(takeUntilDestroyed(this.destroyRef)) : req$;
    sub$.subscribe({
      next: (data) => this.returnLogs = data,
      error: () => this.validationMessage = 'Return logs could not be refreshed.',
    });
  }


  checkOut() {
    if (this.checkingOut) return;
    if (!this.selectedTechnicianId || !this.selectedToolId || !this.selectedAssetTag || !this.dueDate || !this.dueTime) {
      this.validationMessage = 'Please fill all fields before checking out.';
      setTimeout(() => this.validationMessage = '', 4000);
      return;
    }

    const technician = this.technicians.find((t) => t._id.toString() === this.selectedTechnicianId);
    const tool = this.tools.find((t) => t._id === this.selectedToolId);

    const loanData = {
      toolId: tool._id,
      toolName: tool.name,
      assetTag: this.selectedAssetTag,
      technicianId: technician._id.toString(),
      technicianName: technician.name,
      dueDate: `${this.dueDate}T${this.dueTime}:00`,
    };

    this.checkingOut = true;
    this.validationMessage = '';
    this.apiService.post('/inventory/asset-loans', loanData).subscribe({
      next: () => {
        this.checkingOut = false;
        this.ttlCache?.invalidate('inventory:');
        this.fetchLoans({ force: true });
        this.fetchAvailableTools({ force: true });
        this.selectedToolId = '';
        this.selectedAssetTag = '';
        this.selectedTechnicianId = '';
        this.dueDate = '';
        this.dueTime = '17:00';
      },
      error: (err) => {
        this.checkingOut = false;
        this.validationMessage = err.error?.message || 'Failed to check out tool.';
      },
    });
  }

  openReturnModal(loan: ActiveLoan): void {
    this.activeReturnLoan = loan;
    this.returnCondition = this.returnConditions[loan._id!] || 'good';
    this.returnNotes = '';
    this.modalError = '';
    this.showReturnModal = true;
  }

  get isReturnModalDirty(): boolean {
    return this.returnCondition !== 'good' || !!this.returnNotes.trim();
  }

  async closeReturnModal(): Promise<void> {
    if (this.isReturningActiveLoan) return;
    if (this.isReturnModalDirty && !(await confirmDiscard(this.confirmService, 'return details'))) {
      return;
    }
    this.resetReturnModalState();
  }

  /** Resets the modal without confirming — used after a successful submit, where
   *  there is nothing left to discard. */
  private resetReturnModalState(): void {
    this.showReturnModal = false;
    this.activeReturnLoan = null;
    this.returnNotes = '';
    this.modalError = '';
  }

  onConditionChange(): void {
    this.modalError = '';
  }

  confirmReturn(): void {
    if (!this.activeReturnLoan?._id) return;
    if (this.isNotesRequired && !this.returnNotes.trim()) {
      this.modalError = 'Please provide notes detailing the damage or missing parts before confirming.';
      return;
    }
    this.modalError = '';
    this.markReturned(this.activeReturnLoan._id, this.returnCondition, this.returnNotes);
  }

  markReturned(id: string, condition: ReturnCondition = this.returnConditions[id] || 'good', notes: string = '') {
    if (this.returningIds.has(id)) return;
    this.returningIds.add(id);
    const payload: { condition: ReturnCondition; notes?: string } = { condition };
    if (notes && notes.trim()) {
      payload.notes = notes.trim();
    }
    this.apiService.post(`/inventory/asset-loans/return/${id}`, payload).subscribe({
      next: () => {
        this.returningIds.delete(id);
        this.resetReturnModalState();
        this.ttlCache?.invalidate('inventory:');
        this.fetchLoans({ force: true });
        this.fetchReturnLogs({ force: true });
        this.fetchAvailableTools({ force: true });
      },
      error: (err) => {
        this.returningIds.delete(id);
        const errMsg = err.error?.message || 'The tool could not be returned.';
        if (this.showReturnModal) {
          this.modalError = errMsg;
        }
        this.validationMessage = errMsg;
      },
    });
  }

  private withLoanStatus(loans: ActiveLoan[]): ActiveLoan[] {
    return loans.map((loan) => ({
      ...loan,
      status: isLoanOverdue(loan.dueDate) ? 'Overdue' : 'On Time',
    }));
  }
}
