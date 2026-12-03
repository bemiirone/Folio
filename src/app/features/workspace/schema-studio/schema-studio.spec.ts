import { vi, describe, beforeEach, it, expect } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { SchemaStudio } from './schema-studio';
import { CollectionsStore } from '../../../state/collections.store';
import { ToastService } from '../../../core/toast.service';
import type { Collection } from '../../../core/models';

const mockCollection: Collection = {
  id: 'col-1', name: 'Test', icon: 'folder', color: '#FFB224',
  description: '', schema: [
    { id: '1', key: 'title', label: 'Title', type: 'text', required: true },
    { id: '2', key: 'status', label: 'Status', type: 'select', required: false, options: ['Draft', 'Published'] },
  ],
  createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z',
};

function makeMocks() {
  return {
    store: {
      update: vi.fn().mockResolvedValue(true),
      entities: vi.fn(() => []),
      entityMap: vi.fn(() => ({ 'col-1': mockCollection })),
    },
    toasts: {
      warn: vi.fn(),
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      dismiss: vi.fn(),
      runAction: vi.fn(),
      toasts: vi.fn(() => []),
    },
  };
}

@Component({
  standalone: true,
  imports: [SchemaStudio],
  template: `<app-schema-studio [collection]="collection()" (fileDocument)="onFileDoc()" />`,
})
class TestHost {
  collection = signal<Collection>(mockCollection);
  onFileDoc = vi.fn();
}

function getStudio(fixture: ComponentFixture<TestHost>): SchemaStudio {
  return fixture.debugElement.query(By.directive(SchemaStudio)).componentInstance;
}

describe('SchemaStudio', () => {
  let fixture: ComponentFixture<TestHost>;
  let host: TestHost;
  let mocks: ReturnType<typeof makeMocks>;

  beforeEach(async () => {
    mocks = makeMocks();
    await TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [
        { provide: CollectionsStore, useValue: mocks.store },
        { provide: ToastService, useValue: mocks.toasts },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(host).toBeTruthy();
  });

  it('should build rows from collection schema', () => {
    const studio = getStudio(fixture);
    expect(studio['rows'].length).toBe(2);
  });

  it('should mark dirty when rows change', () => {
    const studio = getStudio(fixture);
    expect(studio['dirty']()).toBe(false);
    studio['rows'].at(0).get('label')?.setValue('New Label');
    expect(studio['dirty']()).toBe(true);
  });

  it('should add a new field', () => {
    const studio = getStudio(fixture);
    const before = studio['rows'].length;
    studio['addField']('text');
    expect(studio['rows'].length).toBe(before + 1);
  });

  it('should remove a field', () => {
    const studio = getStudio(fixture);
    const before = studio['rows'].length;
    studio['removeField'](0);
    expect(studio['rows'].length).toBe(before - 1);
  });

  it('should move a field', () => {
    const studio = getStudio(fixture);
    studio['addField']('number');
    studio['addField']('email');
    // After adding: [title, status, number, email]
    // Before move: index 2 = 'number', index 3 = 'email'
    studio['move'](3, 2);
    // After move: [title, status, email, number]
    const at2 = studio['rows'].at(2).get('key')?.value;
    expect(at2).toBe('email');
    const at3 = studio['rows'].at(3).get('key')?.value;
    expect(at3).toBe('number');
  });

  it('should flip required', () => {
    const studio = getStudio(fixture);
    const row = studio['rows'].at(0);
    const before = row.get('required')?.value;
    studio['flipRequired'](row);
    expect(row.get('required')?.value).toBe(!before);
  });

  it('should revert to saved schema', () => {
    const studio = getStudio(fixture);
    studio['rows'].at(0).get('label')?.setValue('Changed');
    studio['revert']();
    expect(studio['dirty']()).toBe(false);
    expect(mocks.toasts.info).toHaveBeenCalled();
  });

  it('should save schema when valid and dirty', async () => {
    const studio = getStudio(fixture);
    studio['rows'].at(0).get('label')?.setValue('Updated');
    await studio['saveSchema']();
    expect(mocks.store.update).toHaveBeenCalledWith('col-1', expect.objectContaining({
      schema: expect.any(Array),
    }));
  });

  it('should not save when not dirty', async () => {
    const studio = getStudio(fixture);
    expect(studio['dirty']()).toBe(false);
    await studio['saveSchema']();
    expect(mocks.store.update).not.toHaveBeenCalled();
  });

  it('should reset preview', () => {
    const studio = getStudio(fixture);
    studio['resetPreview']();
    expect(studio['previewSig']()).toBeTruthy();
  });

  it('should show placeholder for text type', () => {
    const studio = getStudio(fixture);
    const row = studio['rows'].at(0);
    row.get('type')?.setValue('text');
    expect(studio['hasPlaceholder'](row)).toBe(true);
  });

  it('should not show placeholder for select type', () => {
    const studio = getStudio(fixture);
    const row = studio['rows'].at(0);
    row.get('type')?.setValue('select');
    expect(studio['hasPlaceholder'](row)).toBe(false);
  });
});
