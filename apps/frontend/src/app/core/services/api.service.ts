import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, catchError, finalize, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { LoadingService } from './loading.service';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private readonly baseUrl = typeof window !== 'undefined' && window.location.port === '4200'
    ? 'http://localhost:3000/api'
    : '/api';

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private toast: ToastService,
    private loading: LoadingService,
  ) {}

  private getHeaders(): HttpHeaders {
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    });
    const token = this.auth.token();
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  get<T>(endpoint: string, params?: any): Observable<T> {
    this.loading.show();
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach((key) => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, params[key]);
        }
      });
    }

    return this.http
      .get<T>(`${this.baseUrl}/${endpoint}`, {
        headers: this.getHeaders(),
        params: httpParams,
      })
      .pipe(
        catchError((err) => {
          this.handleError(err);
          return throwError(() => err);
        }),
        finalize(() => this.loading.hide()),
      );
  }

  post<T>(endpoint: string, body: any): Observable<T> {
    this.loading.show();
    return this.http
      .post<T>(`${this.baseUrl}/${endpoint}`, body, {
        headers: this.getHeaders(),
      })
      .pipe(
        catchError((err) => {
          this.handleError(err);
          return throwError(() => err);
        }),
        finalize(() => this.loading.hide()),
      );
  }

  put<T>(endpoint: string, body: any): Observable<T> {
    this.loading.show();
    return this.http
      .put<T>(`${this.baseUrl}/${endpoint}`, body, {
        headers: this.getHeaders(),
      })
      .pipe(
        catchError((err) => {
          this.handleError(err);
          return throwError(() => err);
        }),
        finalize(() => this.loading.hide()),
      );
  }

  delete<T>(endpoint: string): Observable<T> {
    this.loading.show();
    return this.http
      .delete<T>(`${this.baseUrl}/${endpoint}`, {
        headers: this.getHeaders(),
      })
      .pipe(
        catchError((err) => {
          this.handleError(err);
          return throwError(() => err);
        }),
        finalize(() => this.loading.hide()),
      );
  }

  private handleError(error: any) {
    const msg = error.error?.message || error.message || 'An unexpected error occurred';
    this.toast.error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
}
