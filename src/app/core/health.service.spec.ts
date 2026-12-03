import { vi, describe, beforeEach, afterEach, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HealthService } from './health.service';
import { ApiService } from './api.service';
import { of, throwError } from 'rxjs';

describe('HealthService', () => {
  let service: HealthService;
  let apiMock: { health: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    apiMock = {
      health: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        HealthService,
        { provide: ApiService, useValue: apiMock },
      ],
    });
    service = TestBed.inject(HealthService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('starts in checking state', () => {
    expect(service.state()).toBe('checking');
  });

  it('goes online when health check succeeds', async () => {
    apiMock.health.mockReturnValue(of({ ok: true, storage: 'mongodb', collections: 0, docs: 0 }));
    await new Promise((r) => setTimeout(r, 50));
    expect(service.state()).toBe('online');
  });

  it('goes offline when health check fails', async () => {
    apiMock.health.mockReturnValue(throwError(() => new Error('fail')));
    await new Promise((r) => setTimeout(r, 50));
    expect(service.state()).toBe('offline');
  });

  it('ping forces a new health check', async () => {
    apiMock.health
      .mockReturnValueOnce(throwError(() => new Error('fail')))
      .mockReturnValueOnce(of({ ok: true, storage: 'mongodb', collections: 0, docs: 0 }));
    await new Promise((r) => setTimeout(r, 50));
    expect(service.state()).toBe('offline');
    service.ping();
    await new Promise((r) => setTimeout(r, 50));
    expect(service.state()).toBe('online');
  });
});
