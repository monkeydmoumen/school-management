import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentSubjectView } from './student-subject-view';

describe('StudentSubjectView', () => {
  let component: StudentSubjectView;
  let fixture: ComponentFixture<StudentSubjectView>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentSubjectView],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentSubjectView);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
