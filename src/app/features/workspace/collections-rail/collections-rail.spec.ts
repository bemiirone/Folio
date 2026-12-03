import { vi, describe, beforeEach, it, expect } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { CollectionsRail } from './collections-rail';
import { HealthService } from '../../../core/health.service';
import type { Collection } from '../../../core/models';

const mockCollections: Collection[] = [
  { id: 'c1', name: 'Birds', icon: 'book-open', color: '#FFB224', description: '', schema: [], createdAt: '', updatedAt: '' },
  { id: 'c2', name: 'Trees', icon: 'folder', color: '#5B8CFF', description: '', schema: [], createdAt: '', updatedAt: '' },
];

function makeHealthMock() {
  return { state: vi.fn(() => 'online'), ping: vi.fn() };
}

@Component({
  standalone: true,
  imports: [CollectionsRail],
  template: `
    <app-collections-rail
      [collections]="collections()"
      [activeId]="activeId()"
      [loading]="loading()"
      (create)="onCreate()"
      (edit)="onEdit($event)"
      (reset)="onReset()"
    />
  `,
})
class TestHost {
  collections = signal<Collection[]>(mockCollections);
  activeId = signal<string | undefined>('c1');
  loading = signal(false);
  onCreate = vi.fn();
  onEdit = vi.fn();
  onReset = vi.fn();
}

function getRail(fixture: ComponentFixture<TestHost>): CollectionsRail {
  return fixture.debugElement.query(By.directive(CollectionsRail)).componentInstance;
}

describe('CollectionsRail', () => {
  let fixture: ComponentFixture<TestHost>;
  let host: TestHost;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [
        { provide: HealthService, useValue: makeHealthMock() },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(host).toBeTruthy();
  });

  it('should toggle confirm reset', () => {
    const rail = getRail(fixture);
    expect(rail['confirmReset']()).toBe(false);
    rail['confirmReset'].set(true);
    expect(rail['confirmReset']()).toBe(true);
  });

  it('should receive collections input', () => {
    const rail = getRail(fixture);
    expect(rail.collections()).toHaveLength(2);
  });

  it('should receive activeId input', () => {
    const rail = getRail(fixture);
    expect(rail.activeId()).toBe('c1');
  });
});
