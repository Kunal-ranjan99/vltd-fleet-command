import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private http = inject(HttpClient);
  private customBaseUrl: string | null = null;

  getBaseUrl(): string {
    if (this.customBaseUrl) return this.customBaseUrl;
    const stored = localStorage.getItem('fleetcommand_api_url');
    if (stored) {
      if (
        stored.includes('98.130.113.96') ||
        stored.includes('cc.novaiq.in') ||
        stored.includes(':3000') ||
        stored.startsWith('http://') ||
        !stored.endsWith('/api')
      ) {
        localStorage.setItem('fleetcommand_api_url', environment.apiUrl);
        return environment.apiUrl;
      }
      return stored;
    }
    return environment.apiUrl;
  }

  setBaseUrl(url: string) {
    this.customBaseUrl = url.trim().replace(/\/+$/, '');
    localStorage.setItem('fleetcommand_api_url', this.customBaseUrl);
  }

  private getHeaders(): HttpHeaders {
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
    });

    const token = localStorage.getItem('fleetcommand_jwt');
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }

    return headers;
  }

  get<T>(endpoint: string, params?: Record<string, any>): Observable<T> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach((key) => {
        if (params[key] !== undefined && params[key] !== null) {
          httpParams = httpParams.set(key, params[key].toString());
        }
      });
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
    const url = `${this.getBaseUrl()}/${cleanEndpoint}`;

    return this.http
      .get<T>(url, { headers: this.getHeaders(), params: httpParams })
      .pipe(catchError(this.handleError));
  }

  post<T>(endpoint: string, body: any): Observable<T> {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
    const url = `${this.getBaseUrl()}/${cleanEndpoint}`;

    return this.http
      .post<T>(url, body, { headers: this.getHeaders() })
      .pipe(catchError(this.handleError));
  }

  delete<T>(endpoint: string): Observable<T> {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
    const url = `${this.getBaseUrl()}/${cleanEndpoint}`;

    return this.http
      .delete<T>(url, { headers: this.getHeaders() })
      .pipe(catchError(this.handleError));
  }

  private handleError(error: any) {
    console.error('[Mobile API Error]:', error);
    let errorMsg = 'Network request failed. Check server connectivity.';
    if (error?.error?.message) {
      errorMsg = Array.isArray(error.error.message)
        ? error.error.message.join(', ')
        : error.error.message;
    } else if (error?.statusText) {
      errorMsg = `Server Error: ${error.status} ${error.statusText}`;
    }
    return throwError(() => new Error(errorMsg));
  }
}
