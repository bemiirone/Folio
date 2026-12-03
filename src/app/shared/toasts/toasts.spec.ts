import { vi, describe, beforeEach, it, expect } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Toasts } from './toasts';
import { ToastService } from '../../core/toast.service';

@Component({
  standalone: true,
  imports: [Toasts],
  template: `<app-toasts />`,
})
class TestHost {}

function makeMock() {
  return {
    warn: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
    runAction: vi.fn(),
    toasts: signal([
      { id: 1, kind: 'success' as const, message: 'Saved!', action: null },
      { id: 2, kind: 'error' as const, message: 'Failed.', action: null },
      { id: 3, kind: 'warn' as const, message: 'Warning!', action: null },
      { id: 4, kind: 'info' as const, message: 'Info here.', action: null },
    ]),
  };
}

describe('Toasts', () => {
  let fixture: ComponentFixture<TestHost>;
  let mock: ReturnType<typeof makeMock>;

  beforeEach(async () => {
    mock = makeMock();
    await TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [{ provide: ToastService, useValue: mock }],
    }).compileComponents();
    fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render all toasts from the service', () => {
    const items = fixture.nativeElement.querySelectorAll('[role="status"]');
    expect(items.length).toBe(4);
  });

  it('should dismiss a toast when close is clicked', () => {
    const closeBtns = fixture.nativeElement.querySelectorAll('button[aria-label="Dismiss notification"]');
    closeBtns[0].click();
    expect(mock.dismiss).toHaveBeenCalledWith(1);
  });

  it('should run action when action button is clicked', () => {
    const actionSpy = vi.fn();
    const mockWithAction = {
      ...mock,
      toasts: signal([
        { id: 5, kind: 'success' as const, message: 'Saved!', action: { label: 'Undo', run: actionSpy } },
      ]),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [{ provide: ToastService, useValue: mockWithAction }],
    });
    const f = TestBed.createComponent(TestHost);
    f.detectChanges();
    const actionBtn = f.nativeElement.querySelector('button');
    actionBtn.click();
    expect(mockWithAction.runAction).toHaveBeenCalled();
  });
});
