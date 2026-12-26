import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SubmitHomeworkModal } from './submit-homework-modal';

describe('SubmitHomeworkModal', () => {
  let component: SubmitHomeworkModal;
  let fixture: ComponentFixture<SubmitHomeworkModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubmitHomeworkModal],
    }).compileComponents();

    fixture = TestBed.createComponent(SubmitHomeworkModal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
