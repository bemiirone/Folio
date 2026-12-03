import { vi, describe, beforeEach, it, expect } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CollectionDialog } from './collection-dialog';
import { CollectionsStore } from '../../../state/collections.store';
import { ToastService } from '../../../core/toast.service';
import { provideRouter } from '@angular/router';
import type { Collection } from '../../../core/models';

const mockCollection: Collection = {
  id: 'col-1', name: 'Test Collection', icon: 'folder', color: '#FFB224',
  description: 'A test collection', schema: [],
  createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z',
};

function makeMocks() {
  return {
    store: {
      create: vi.fn().mockResolvedValue({ id: 'new-1' }),
      update: vi.fn().mockResolvedValue(true),
      remove: vi.fn().mockResolvedValue(true),
      entities: vi.fn(() => []),
    },
    toasts: {
      warn: vi.fn(), success: vi.fn(), error: vi.fn(),
      info: vi.fn(), dismiss: vi.fn(), runAction: vi.fn(),
      toasts: vi.fn(() => []),
    },
  };
}

@Component({
  standalone: true,
  imports: [CollectionDialog],
  template: `<app-collection-dialog [collection]="col()" (closed)="onClosed()" />`,
})
class TestHostNew {
  col = signal<Collection | null>(null);
  onClosed = vi.fn();
}

@Component({
  standalone: true,
  imports: [CollectionDialog],
  template: `<app-collection-dialog [collection]="col()" (closed)="onClosed()" />`,
})
class TestHostEdit {
  col = signal<Collection | null>(mockCollection);
  onClosed = vi.fn();
}

function getDialog(fixture: ComponentFixture<TestHostNew | TestHostEdit>): CollectionDialog {
  return fixture.debugElement.query(By.directive(CollectionDialog)).componentInstance;
}

describe('CollectionDialog', () => {
  let mocks: ReturnType<typeof makeMocks>;

  beforeEach(async () => {
    mocks = makeMocks();
    await TestBed.configureTestingModule({
      imports: [TestHostNew, TestHostEdit],
      providers: [
        { provide: CollectionsStore, useValue: mocks.store },
        { provide: ToastService, useValue: mocks.toasts },
        provideRouter([]),
      ],
    }).compileComponents();
  });

  describe('creation mode', () => {
    it('should create', () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      expect(fixture.componentInstance).toBeTruthy();
    });

    it('should initialize form with empty name', () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const form = getDialog(fixture)['form'];
      expect(form.get('name')?.value).toBe('');
      expect(form.get('icon')?.value).toBe('folder');
    });

    it('should pick an icon', () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      getDialog(fixture)['pick']('icon', 'star');
      const form = getDialog(fixture)['form'];
      expect(form.get('icon')?.value).toBe('star');
      expect(form.get('icon')?.dirty).toBe(true);
    });

    it('should pick a color', () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      getDialog(fixture)['pick']('color', '#FFFFFF');
      const form = getDialog(fixture)['form'];
      expect(form.get('color')?.value).toBe('#FFFFFF');
    });
  });

  describe('edit mode', () => {
    it('should initialize form with collection data', () => {
      const fixture = TestBed.createComponent(TestHostEdit);
      fixture.detectChanges();
      const form = getDialog(fixture)['form'];
      expect(form.get('name')?.value).toBe('Test Collection');
      expect(form.get('description')?.value).toBe('A test collection');
      expect(form.get('color')?.value).toBe('#FFB224');
    });
  });
});
