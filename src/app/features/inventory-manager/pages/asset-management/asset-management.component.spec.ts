import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { ApiService } from '../../../../core/services/api.service';
import { ConfirmService } from '../../../../services/confirm.service';
import { AssetManagementDashboardComponent } from './asset-management.component';

describe('AssetManagementDashboardComponent HTTP contract', () => {
  let component: AssetManagementDashboardComponent;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/inventory`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ApiService, provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    component = new AssetManagementDashboardComponent(TestBed.inject(ApiService), TestBed.inject(ConfirmService));
    http = TestBed.inject(HttpTestingController);
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-08-24T10:30:00.000Z'));
  });

  afterEach(() => {
    http.verify();
    jasmine.clock().uninstall();
  });

  it('loads all four tool-lending resources atomically from exact endpoints', () => {
    component.fetchData();
    const fixtures: Array<[string, object]> = [
      ['/technicians', [{ _id: 'technician-1', name: 'Fixture Technician' }]],
      ['/available-tools', [{ _id: 'tool-1', name: 'Vacuum Pump', availableSerialNumbers: ['TAG-1'] }]],
      ['/asset-loans', [{
        _id: 'loan-1', toolId: 'tool-1', toolName: 'Vacuum Pump', assetTag: 'TAG-2',
        technicianId: 'technician-1', technicianName: 'Fixture Technician',
        checkedOutAt: '2026-08-20T00:00:00.000Z', dueDate: '2026-08-25T00:00:00.000Z',
      }]],
      ['/asset-return-logs', []],
    ];
    for (const [path, body] of fixtures) {
      const request = http.expectOne(`${baseUrl}${path}`);
      expect(request.request.method).withContext(path).toBe('GET');
      request.flush(body);
    }

    expect(component.loading).toBeFalse();
    expect(component.loans[0].status).toBe('On Time');
  });

  it('posts the exact serialized-tool checkout payload', () => {
    component.technicians = [{ _id: 'technician-1', name: 'Fixture Technician' }];
    component.tools = [{ _id: 'tool-1', name: 'Vacuum Pump', availableSerialNumbers: ['TAG-1'] }];
    component.selectedTechnicianId = 'technician-1';
    component.selectedToolId = 'tool-1';
    component.selectedAssetTag = 'TAG-1';
    component.dueDate = '2026-08-30';
    component.dueTime = '17:00';

    component.checkOut();
    const request = http.expectOne(`${baseUrl}/asset-loans`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      toolId: 'tool-1',
      toolName: 'Vacuum Pump',
      assetTag: 'TAG-1',
      technicianId: 'technician-1',
      technicianName: 'Fixture Technician',
      dueDate: '2026-08-30T17:00:00',
    });
    request.flush({ message: 'Fixture rejection' }, { status: 409, statusText: 'Conflict' });
  });

  it('posts the selected return condition to the exact tool-return endpoint', () => {
    component.returnConditions['loan-1'] = 'damaged';
    component.markReturned('loan-1');
    const request = http.expectOne(`${baseUrl}/asset-loans/return/loan-1`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ condition: 'damaged' });
    request.flush({ message: 'Fixture rejection' }, { status: 409, statusText: 'Conflict' });
  });

  it('manages return modal state and posts condition with notes when confirmed', () => {
    const loan = {
      _id: 'loan-42',
      toolId: 'tool-42',
      toolName: 'Manifold Gauge',
      assetTag: 'TAG-42',
      technicianId: 'tech-1',
      technicianName: 'Alice Tech',
      checkedOutAt: '2026-08-20T00:00:00.000Z',
      dueDate: '2026-08-25T00:00:00.000Z',
    };

    component.openReturnModal(loan);
    expect(component.showReturnModal).toBeTrue();
    expect(component.activeReturnLoan).toBe(loan);
    expect(component.returnCondition).toBe('good');

    component.returnCondition = 'damaged';
    component.returnNotes = 'Cracked sight glass';
    component.confirmReturn();

    const request = http.expectOne(`${baseUrl}/asset-loans/return/loan-42`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      condition: 'damaged',
      notes: 'Cracked sight glass',
    });
    request.flush({ success: true });

    // Expect data refresh calls after successful return
    http.expectOne(`${baseUrl}/asset-loans`).flush([]);
    http.expectOne(`${baseUrl}/asset-return-logs`).flush([]);
    http.expectOne(`${baseUrl}/available-tools`).flush([]);

    expect(component.showReturnModal).toBeFalse();
    expect(component.activeReturnLoan).toBeNull();
  });

  it('keeps a loan on time when due today and marks overdue when due yesterday', () => {
    component.fetchData();
    const fixtures: Array<[string, object]> = [
      ['/technicians', []],
      ['/available-tools', []],
      ['/asset-loans', [
        {
          _id: 'loan-today', toolId: 'tool-1', toolName: 'Vacuum Pump', assetTag: 'TAG-1',
          technicianId: 'tech-1', technicianName: 'Tech',
          checkedOutAt: '2026-08-20T00:00:00.000Z', dueDate: '2026-08-24T00:00:00.000Z',
        },
        {
          _id: 'loan-yesterday', toolId: 'tool-2', toolName: 'Recovery Machine', assetTag: 'TAG-2',
          technicianId: 'tech-1', technicianName: 'Tech',
          checkedOutAt: '2026-08-20T00:00:00.000Z', dueDate: '2026-08-23T00:00:00.000Z',
        },
      ]],
      ['/asset-return-logs', []],
    ];
    for (const [path, body] of fixtures) {
      http.expectOne(`${baseUrl}${path}`).flush(body);
    }

    expect(component.loans[0].status).toBe('On Time');
    expect(component.loans[1].status).toBe('Overdue');
  });

  it('enforces notes requirement when tool condition is damaged or incomplete, but allows optional notes for good', () => {
    const loan = {
      _id: 'loan-notes-1',
      toolId: 'tool-1',
      toolName: 'Flaring Tool',
      assetTag: 'TAG-FLARE-1',
      technicianId: 'tech-1',
      technicianName: 'Bob Tech',
      checkedOutAt: '2026-08-20T00:00:00.000Z',
      dueDate: '2026-08-26T00:00:00.000Z',
    };

    component.openReturnModal(loan);
    expect(component.showReturnModal).toBeTrue();
    expect(component.returnCondition).toBe('good');
    expect(component.isNotesRequired).toBeFalse();
    expect(component.isConfirmDisabled).toBeFalse();

    // Change to damaged - notes become required
    component.returnCondition = 'damaged';
    expect(component.isNotesRequired).toBeTrue();
    expect(component.isConfirmDisabled).toBeTrue();

    // Calling confirmReturn directly without notes sets modalError and blocks submission
    component.confirmReturn();
    expect(component.modalError).toContain('Please provide notes');
    http.expectNone(`${baseUrl}/asset-loans/return/loan-notes-1`);

    // Changing to incomplete - notes remain required
    component.returnCondition = 'incomplete';
    component.onConditionChange();
    expect(component.modalError).toBe('');
    expect(component.isNotesRequired).toBeTrue();
    expect(component.isConfirmDisabled).toBeTrue();

    // Providing notes enables confirmation
    component.returnNotes = 'Missing flaring cone adapter';
    expect(component.isConfirmDisabled).toBeFalse();

    component.confirmReturn();
    const request = http.expectOne(`${baseUrl}/asset-loans/return/loan-notes-1`);
    expect(request.request.body).toEqual({
      condition: 'incomplete',
      notes: 'Missing flaring cone adapter',
    });
    request.flush({ success: true });

    http.expectOne(`${baseUrl}/asset-loans`).flush([]);
    http.expectOne(`${baseUrl}/asset-return-logs`).flush([]);
    http.expectOne(`${baseUrl}/available-tools`).flush([]);
    expect(component.showReturnModal).toBeFalse();
  });

  it('handles tool return failure by displaying error inside the modal', () => {
    const loan = {
      _id: 'loan-err-1',
      toolId: 'tool-1',
      toolName: 'Recovery Unit',
      assetTag: 'TAG-REC-1',
      technicianId: 'tech-1',
      technicianName: 'Bob Tech',
      checkedOutAt: '2026-08-20T00:00:00.000Z',
      dueDate: '2026-08-26T00:00:00.000Z',
    };

    component.openReturnModal(loan);
    component.confirmReturn();

    const request = http.expectOne(`${baseUrl}/asset-loans/return/loan-err-1`);
    request.flush({ message: 'Serialized asset loan state is inconsistent' }, { status: 409, statusText: 'Conflict' });

    expect(component.modalError).toBe('Serialized asset loan state is inconsistent');
    expect(component.showReturnModal).toBeTrue();
    expect(component.returningIds.has('loan-err-1')).toBeFalse();
  });

  it('closes return modal on Escape key press unless currently submitting', () => {
    const loan = {
      _id: 'loan-esc-1',
      toolId: 'tool-1',
      toolName: 'Vacuum Pump',
      assetTag: 'TAG-VAC-1',
      technicianId: 'tech-1',
      technicianName: 'Bob Tech',
      checkedOutAt: '2026-08-20T00:00:00.000Z',
      dueDate: '2026-08-26T00:00:00.000Z',
    };

    component.openReturnModal(loan);
    expect(component.showReturnModal).toBeTrue();

    // Escape closes modal
    component.onEscapeKey();
    expect(component.showReturnModal).toBeFalse();
    expect(component.activeReturnLoan).toBeNull();

    // While submitting, Escape is ignored
    component.openReturnModal(loan);
    component.returningIds.add('loan-esc-1');
    component.onEscapeKey();
    expect(component.showReturnModal).toBeTrue();
  });
});

