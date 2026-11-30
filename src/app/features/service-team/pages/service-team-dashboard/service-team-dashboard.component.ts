import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { TeamSessionService } from '../../services/team-session.service';
import { PortalIconsModule } from '../../../../shared/components/portal-icons/portal-icons.module';

interface DashboardSummary {
  activeJobs: number;
  serviceRequests: number;
  installations: number;
  maintenances: number;
}

interface DashboardActivityApiItem {
  type: string;
  title: string;
  timestamp: string | Date;
}

interface DashboardActivityItem {
  svg: string;
  title: string;
  time: string;
}

interface DashboardAlertItem {
  title: string;
  subtitle: string;
  action: string;
  urgent: boolean;
}

@Component({
  selector: 'app-main-technician-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, HttpClientModule, PortalIconsModule],
  templateUrl: './service-team-dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './service-team-dashboard.component.css'
})
/**
 * Coordinates dashboard data retrieval and action routing for the active team.
 * Keeping API mapping in this container avoids leaking transport details to templates.
 */
export class ServiceTeamDashboardComponent implements OnInit {
  today = new Date();
  searchQuery = '';
  teamLabel = 'Team Lead';

  dashboardData: DashboardSummary = {
    activeJobs: 0,
    serviceRequests: 0,
    installations: 0,
    maintenances: 0
  };

  constructor(
    private router: Router,
    private http: HttpClient,
    private readonly teamSessionService: TeamSessionService
  ) {
    this.teamLabel = teamSessionService.getTeamName();
  }

  /** Loads dashboard summary, activity, and alerts after the component starts. */
  ngOnInit(): void {
    this.fetchTeamDetails();
    this.fetchDashboardSummary();
    this.fetchRecentActivity();
    this.fetchUrgentAlerts();
  }

  /** Fetches the team details to display the actual team name instead of the logged-in user's name. */
  fetchTeamDetails(): void {
    this.http.get<any>(`${environment.apiBaseUrl}/team-details${this.teamSessionService.buildTeamQuery()}`).subscribe({
      next: (response) => {
        if (response.success && response.data?.team?.teamName) {
          this.teamLabel = response.data.team.teamName;
        }
      },
      error: (err) => {
        console.error('Error fetching team details:', err);
      }
    });
  }

  /** Fetches the dashboard summary from the backend API. */
  fetchDashboardSummary(): void {
    this.http.get<any>(`${environment.apiBaseUrl}/dashboard/summary${this.teamSessionService.buildTeamQuery()}`).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          const inProgressServiceRequests = Number(response.data.inProgressServiceRequests ?? 0);
          const inProgressInstallations = Number(response.data.inProgressInstallations ?? 0);
          const inProgressMaintenances = Number(response.data.inProgressMaintenances ?? 0);
          const activeJobsFromParts = inProgressServiceRequests + inProgressInstallations + inProgressMaintenances;

          this.dashboardData = {
            activeJobs: response.data.activeJobs ?? activeJobsFromParts,
            serviceRequests: response.data.serviceRequests ?? 0,
            // Keep compatibility with older payloads that still return teamAvailable.
            installations: response.data.installations ?? response.data.teamAvailable ?? 0,
            maintenances: response.data.maintenances ?? 0
          };
        }
      },
      error: (err) => {
        console.error('Error fetching dashboard summary:', err);
      }
    });
  }

  /**
   * Fetches the latest activity items and maps them into the view model.
   * A named limit constant avoids hidden UI behavior changes from magic numbers.
   */
  fetchRecentActivity(): void {
    const teamQuery = this.teamSessionService.buildTeamQuery().replace('?', '&');
    this.http.get<any>(`${environment.apiBaseUrl}/dashboard/activity?limit=5${teamQuery}`).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.activity = (response.data as DashboardActivityApiItem[]).map((item: DashboardActivityApiItem) => ({
            svg: this.getActivityIcon(item.type),
            title: item.title,
            time: this.formatTime(item.timestamp)
          }));
          this.filteredActivity = [...this.activity];
        }
      },
      error: (err) => {
        console.error('Error fetching activity:', err);
      }
    });
  }

  /** Fetches urgent alerts and mirrors them into the filtered list. */
  fetchUrgentAlerts(): void {
    this.http.get<any>(`${environment.apiBaseUrl}/dashboard/alerts${this.teamSessionService.buildTeamQuery()}`).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.alerts = response.data as DashboardAlertItem[];
          this.filteredAlerts = [...this.alerts];
        }
      },
      error: (err) => {
        console.error('Error fetching alerts:', err);
      }
    });
  }

  /** Returns the icon SVG for a dashboard activity type. */
  private getActivityIcon(type: string): string {
    const iconMap: Record<'inspection' | 'installation' | 'service' | 'maintenance', string> = {
      inspection: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/></svg>`,
      installation: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
      service: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/><path d="m3 7 2 2"/><path d="m21 15-2-2"/></svg>`,
      maintenance: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`
    };
    const normalizedType = type.toLowerCase();
    if (normalizedType === 'inspection' || normalizedType === 'installation' || normalizedType === 'service' || normalizedType === 'maintenance') {
      return iconMap[normalizedType];
    }
    return iconMap.inspection;
  }

  /** Converts a timestamp into a relative or formatted date string. */
  private formatTime(timestamp: string | Date): string {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} mins ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    return date.toLocaleDateString();
  }

  private get baseRoute(): string {
    const url = decodeURIComponent(this.router.url);
    if (url.includes('/service-team-a') || url.includes('/service team a')) return '/service-team-a';
    if (url.includes('/service-team-b') || url.includes('/service team b')) return '/service-team-b';
    return '/service-team';
  }

  /** Navigates the user to the Assigned Jobs tab. */
  navigateToInspections(): void {
    this.router.navigate([this.baseRoute + '/assigned-jobs']);
  }

  /** Navigates the user to the materials request page. */
  navigateToMaterials(): void {
    this.router.navigate(['/main-technician-materials']);
  }

  /** Navigates the user to the team management page. */
  navigateToTeamManagement(): void {
    this.router.navigate([this.baseRoute + '/team-details']);
  }

  /** Handles the selected dashboard alert action. */
  onAlertAction(alert: DashboardAlertItem): void {
    if (alert.action === 'Assign') {
      this.router.navigate([this.baseRoute + '/team-details']);
    } else if (alert.action === 'Review') {
      // Route based on alert type
      if (alert.title === 'Team Status') {
        this.router.navigate([this.baseRoute + '/team-details']);
      } else if (alert.title === 'Jobs Completed') {
        this.router.navigate([this.baseRoute + '/assigned-jobs']);
      } else {
        // Default to materials for other review actions
        this.router.navigate(['/main-technician-materials']);
      }
    }
  }

  /** Updates search query and triggers application filter. */
  onSearch(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    this.searchQuery = inputElement.value;
    this.applySearch();
  }

  activity: DashboardActivityItem[] = [];
  alerts: DashboardAlertItem[] = [];

  filteredActivity: DashboardActivityItem[] = [];
  filteredAlerts: DashboardAlertItem[] = [];

  /** Reapplies the dashboard search filter to activity and alerts. */
  private applySearch(): void {
    const normalized = this.searchQuery.toLowerCase();

    if (!normalized) {
      this.filteredActivity = [...this.activity];
      this.filteredAlerts = [...this.alerts];
      return;
    }

    this.filteredActivity = this.activity.filter((item) => {
      return item.title.toLowerCase().includes(normalized) || item.time.toLowerCase().includes(normalized);
    });

    this.filteredAlerts = this.alerts.filter((alert) => {
      return (
        alert.title.toLowerCase().includes(normalized) ||
        alert.subtitle.toLowerCase().includes(normalized) ||
        alert.action.toLowerCase().includes(normalized)
      );
    });
  }
}
