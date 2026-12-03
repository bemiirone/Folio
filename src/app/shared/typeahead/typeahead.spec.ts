import { vi, describe, beforeEach, it, expect } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Typeahead } from './typeahead';
import { ApiService } from '../../core/api.service';
import { CollectionsStore } from '../../state/collections.store';
import { SearchHit } from '../../core/models';

function makeMocks() {
  return {
    api: { search: vi.fn().mockReturnValue(of([] as SearchHit[])) },
    collections: { totalDocs: vi.fn(() => 0), entities: vi.fn(() => []), loaded: vi.fn(() => false), loading: vi.fn(() => false), error: vi.fn(() => null) },
  };
}

function c(fixture: ComponentFixture<Typeahead>): Typeahead {
  return fixture.componentInstance;
}

function makeHit(id: string, title: string): SearchHit {
  return {
    doc: { id, collectionId: 'c1', title, values: {}, tags: [], starred: false, createdAt: '', updatedAt: '' },
    collectionId: 'c1', collectionName: 'C', icon: 'folder', color: '#FFB224',
    snippet: title.toLowerCase(), matchField: 'Title',
  };
}

describe('Typeahead', () => {
  let fixture: ComponentFixture<Typeahead>;

  beforeEach(async () => {
    const mocks = makeMocks();
    await TestBed.configureTestingModule({
      imports: [Typeahead],
      providers: [
        { provide: ApiService, useValue: mocks.api },
        { provide: CollectionsStore, useValue: mocks.collections },
        provideRouter([]),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Typeahead);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(c(fixture)).toBeTruthy();
  });

  it('should have a search input', () => {
    const input = fixture.nativeElement.querySelector('input[role="combobox"]');
    expect(input).toBeTruthy();
  });

  it('should update query on input', () => {
    const input = fixture.nativeElement.querySelector('input');
    input.value = 'test';
    input.dispatchEvent(new Event('input'));
    expect(c(fixture)['query']()).toBe('test');
  });

  it('should open dropdown when focused', () => {
    const input = fixture.nativeElement.querySelector('input');
    input.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(c(fixture)['open']()).toBe(true);
  });

  it('should close dropdown on Escape', () => {
    c(fixture)['focused'].set(true);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(c(fixture)['focused']()).toBe(false);
  });

  it('should navigate with ArrowDown', () => {
    c(fixture)['results'].set([makeHit('1', 'A'), makeHit('2', 'B'), makeHit('3', 'C')]);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(c(fixture)['active']()).toBe(1);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(c(fixture)['active']()).toBe(2);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(c(fixture)['active']()).toBe(0);
  });

  it('should navigate with ArrowUp', () => {
    c(fixture)['results'].set([makeHit('1', 'A'), makeHit('2', 'B')]);
    c(fixture)['active'].set(1);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(c(fixture)['active']()).toBe(0);
  });

  it('should close dropdown when clicking outside', () => {
    c(fixture)['focused'].set(true);
    fixture.detectChanges();
    const event = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(event, 'target', { value: document.body });
    document.body.dispatchEvent(event);
    expect(c(fixture)['focused']()).toBe(false);
  });
});
