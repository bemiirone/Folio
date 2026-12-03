import { vi, describe, beforeEach, it, expect } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DocumentsPanel } from './documents-panel';
import { DocumentsStore } from '../../../state/documents.store';
import { HealthService } from '../../../core/health.service';
import type { Collection } from '../../../core/models';

const mockCollection: Collection = {
  id: 'col-1', name: 'Test', icon: 'folder', color: '#FFB224',
  description: '', schema: [], createdAt: '', updatedAt: '',
};

function makeMocks() {
  return {
    store: {
      setQuery: vi.fn(),
      setSort: vi.fn(),
      setFilters: vi.fn(),
      load: vi.fn(),
      q: vi.fn(() => ''),
      sort: vi.fn(() => 'updated_desc'),
      filter: vi.fn(() => 'all'),
      tag: vi.fn(() => null),
      collectionId: vi.fn(() => 'col-1'),
      selectedIds: vi.fn(() => []),
      count: vi.fn(() => 0),
      topTags: vi.fn(() => []),
      loading: vi.fn(() => false),
      error: vi.fn(() => null),
      entities: vi.fn(() => []),
      selectedCount: vi.fn(() => 0),
      allSelected: vi.fn(() => false),
      selectAllVisible: vi.fn(),
      bulkRemove: vi.fn(),
      clearSelection: vi.fn(),
      toggleSelect: vi.fn(),
      toggleStar: vi.fn(),
      duplicate: vi.fn(),
      remove: vi.fn(),
    },
    health: {
      state: vi.fn(() => 'online'),
      ping: vi.fn(),
    },
  };
}

@Component({
  standalone: true,
  imports: [DocumentsPanel],
  template: `<app-documents-panel [collection]="collection()" (newDoc)="onNewDoc()" (openDoc)="onOpenDoc($event)" />`,
})
class TestHost {
  collection = signal<Collection>(mockCollection);
  onNewDoc = vi.fn();
  onOpenDoc = vi.fn();
}

function getPanel(fixture: ComponentFixture<TestHost>): DocumentsPanel {
  return fixture.debugElement.query(By.directive(DocumentsPanel)).componentInstance;
}

describe('DocumentsPanel', () => {
  let fixture: ComponentFixture<TestHost>;
  let host: TestHost;
  let mocks: ReturnType<typeof makeMocks>;

  beforeEach(async () => {
    mocks = makeMocks();
    await TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [
        { provide: DocumentsStore, useValue: mocks.store },
        { provide: HealthService, useValue: mocks.health },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(host).toBeTruthy();
  });

  it('should call store.setQuery on query input', () => {
    const input = fixture.nativeElement.querySelector('input[type="text"], input[placeholder*="filter"]');
    if (input) {
      input.value = 'hello';
      input.dispatchEvent(new Event('input'));
      expect(mocks.store.setQuery).toHaveBeenCalledWith('hello');
    }
  });

  it('should clear query on clearQuery', () => {
    const panel = getPanel(fixture);
    panel['clearQuery']();
    expect(mocks.store.setQuery).toHaveBeenCalledWith('');
  });

  it('should clear all filters on clearAllFilters', () => {
    const panel = getPanel(fixture);
    panel['clearAllFilters']();
    expect(mocks.store.setQuery).toHaveBeenCalledWith('');
    expect(mocks.store.setFilters).toHaveBeenCalledWith({ filter: 'all', tag: null });
  });

  it('should set sort on change', () => {
    const panel = getPanel(fixture);
    const event = { target: { value: 'title_asc' } } as unknown as Event;
    panel['onSort'](event);
    expect(mocks.store.setSort).toHaveBeenCalledWith('title_asc');
  });

  it('should reload on retry', () => {
    const panel = getPanel(fixture);
    panel['retry']();
    expect(mocks.store.load).toHaveBeenCalled();
  });
});
