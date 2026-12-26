import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GradeModal } from './grade-modal';

describe('GradeModal', () => {
  let component: GradeModal;
  let fixture: ComponentFixture<GradeModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GradeModal],
    }).compileComponents();

    fixture = TestBed.createComponent(GradeModal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
