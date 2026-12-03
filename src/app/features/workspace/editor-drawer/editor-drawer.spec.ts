import { vi, describe, beforeEach, it, expect } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { EditorDrawer } from './editor-drawer';
import type { Collection, DocRecord } from '../../../core/models';
import { DocumentsStore } from '../../../state/documents.store';
import { ToastService } from '../../../core/toast.service';

const mockCollection: Collection = {
  id: 'col-1', name: 'Test Collection', icon: 'folder', color: '#FFB224',
  description: '', schema: [
    { id: '1', key: 'author', label: 'Author', type: 'text', required: false },
    { id: '2', key: 'status', label: 'Status', type: 'select', required: false, options: ['A', 'B'] },
  ],
  createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z',
};

const mockDoc: DocRecord = {
  id: 'doc-1', collectionId: 'col-1', title: 'Existing Doc',
  values: { author: 'Alice' }, tags: ['test'], starred: false,
  createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z',
};

/* ---- Test hosts ---- */

@Component({
  standalone: true,
  imports: [EditorDrawer],
  template: `<app-editor-drawer [collection]="collection()" [doc]="doc()" (closed)="onClosed()" />`,
})
class TestHostNew {
  collection = signal<Collection>(mockCollection);
  doc = signal<DocRecord | null>(null);
  onClosed = vi.fn();
}

@Component({
  standalone: true,
  imports: [EditorDrawer],
  template: `<app-editor-drawer [collection]="collection()" [doc]="doc()" (closed)="onClosed()" />`,
})
class TestHostEdit {
  collection = signal<Collection>(mockCollection);
  doc = signal<DocRecord | null>(mockDoc);
  onClosed = vi.fn();
}

function makeMocks() {
  return {
    store: {
      create: vi.fn().mockResolvedValue({ id: 'new-1' }),
      update: vi.fn().mockResolvedValue(true),
      remove: vi.fn().mockResolvedValue(undefined),
    },
    toasts: {
      warn: vi.fn(),
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      dismiss: vi.fn(),
      runAction: vi.fn(),
      toasts: signal([]),
    },
  };
}

function getDrawer(fixture: ComponentFixture<TestHostNew | TestHostEdit>): InstanceType<typeof EditorDrawer> {
  return fixture.debugElement.query(By.directive(EditorDrawer)).componentInstance;
}

function getDrawerEl(fixture: ComponentFixture<TestHostNew | TestHostEdit>): HTMLElement {
  return fixture.debugElement.query(By.directive(EditorDrawer)).nativeElement as HTMLElement;
}

/* ---- Mock scrollIntoView for jsdom ---- */
beforeAll(() => {
  if (!HTMLElement.prototype.scrollIntoView) {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  }
});

describe('EditorDrawer', () => {
  let mocks: ReturnType<typeof makeMocks>;

  beforeEach(async () => {
    mocks = makeMocks();
    await TestBed.configureTestingModule({
      imports: [TestHostNew, TestHostEdit],
      providers: [
        { provide: DocumentsStore, useValue: mocks.store },
        { provide: ToastService, useValue: mocks.toasts },
      ],
    }).compileComponents();
  });

  describe('creation', () => {
    it('should create', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      expect(fixture.componentInstance).toBeTruthy();
    });

    it('should initialize form for a new document', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      expect(form).toBeTruthy();
      expect(form!.get('title')?.value).toBe('');
      expect(form!.get('tags')?.value).toEqual([]);
      expect(form!.get('starred')?.value).toBe(false);
    });

    it('should initialize form with existing document data', async () => {
      const fixture = TestBed.createComponent(TestHostEdit);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      expect(form!.get('title')?.value).toBe('Existing Doc');
      expect(form!.get('tags')?.value).toEqual(['test']);
      expect(form!.get('starred')?.value).toBe(false);
      expect(form!.get('values')?.get('author')?.value).toBe('Alice');
    });
  });

  describe('titleError', () => {
    it('returns null when valid', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      expect(drawer['titleError'](form!)).toBeNull();
    });

    it('returns required message when touched and empty', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      form!.get('title')?.setValue('');
      form!.get('title')?.markAsTouched();
      expect(drawer['titleError'](form!)).toBe('A title is required.');
    });

    it('returns max-length message when too long', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      form!.get('title')?.setValue('x'.repeat(161));
      form!.get('title')?.markAsTouched();
      expect(drawer['titleError'](form!)).toBe('Keep it under 160 characters.');
    });
  });

  describe('flipStar', () => {
    it('toggles the starred control', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      expect(form!.get('starred')?.value).toBe(false);
      drawer['flipStar'](form!);
      expect(form!.get('starred')?.value).toBe(true);
      expect(form!.get('starred')?.dirty).toBe(true);
    });
  });

  describe('attemptClose', () => {
    it('emits closed when form is clean', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const host = fixture.componentInstance;
      const drawer = getDrawer(fixture);
      drawer['attemptClose']();
      expect(host.onClosed).toHaveBeenCalled();
    });

    it('shows confirm dialog when form is dirty', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const host = fixture.componentInstance;
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      form!.get('title')?.setValue('Changed');
      form!.markAsDirty();
      drawer['attemptClose']();
      expect(drawer['confirmDiscard']()).toBe(true);
      expect(host.onClosed).not.toHaveBeenCalled();
    });
  });

  describe('save', () => {
    it('warns and marks touched when form is invalid', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      form!.get('title')?.setValue('');
      await drawer['save']();
      expect(mocks.toasts.warn).toHaveBeenCalled();
      expect(form!.get('title')?.touched).toBe(true);
      expect(mocks.store.create).not.toHaveBeenCalled();
    });

    it('creates a new document when no doc is provided', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const host = fixture.componentInstance;
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      form!.get('title')?.setValue('New Document');
      await drawer['save']();
      expect(mocks.store.create).toHaveBeenCalledWith(
        expect.objectContaining({ collectionId: 'col-1', title: 'New Document' }),
      );
      expect(host.onClosed).toHaveBeenCalled();
    });

    it('updates an existing document', async () => {
      const fixture = TestBed.createComponent(TestHostEdit);
      fixture.detectChanges();
      const host = fixture.componentInstance;
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      form!.get('title')?.setValue('Updated Title');
      await drawer['save']();
      expect(mocks.store.update).toHaveBeenCalledWith('doc-1', expect.objectContaining({ title: 'Updated Title' }));
      expect(host.onClosed).toHaveBeenCalled();
    });
  });

  describe('deleteDoc', () => {
    it('emits closed and calls store.remove', async () => {
      const fixture = TestBed.createComponent(TestHostEdit);
      fixture.detectChanges();
      const host = fixture.componentInstance;
      const drawer = getDrawer(fixture);
      await drawer['deleteDoc'](mockDoc);
      expect(host.onClosed).toHaveBeenCalled();
      expect(mocks.store.remove).toHaveBeenCalledWith(mockDoc);
    });
  });

  describe('onKeydown', () => {
    it('calls attemptClose on Escape', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const drawerEl = getDrawerEl(fixture);
      const spy = vi.spyOn(drawer as any, 'attemptClose');
      drawerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(spy).toHaveBeenCalled();
    });

    it('calls save on Ctrl+Enter', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const drawerEl = getDrawerEl(fixture);
      const spy = vi.spyOn(drawer as any, 'save');
      drawerEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('form values group', () => {
    it('has a values FormGroup with schema fields', async () => {
      const fixture = TestBed.createComponent(TestHostNew);
      fixture.detectChanges();
      const drawer = getDrawer(fixture);
      const form = drawer['formSig']();
      expect(form).toBeTruthy();
      expect(form!.get('values')).toBeTruthy();
      expect(form!.get('values')?.get('author')).toBeTruthy();
    });
  });
});
