import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentTopbar } from './student-topbar';

describe('StudentTopbar', () => {
  let component: StudentTopbar;
  let fixture: ComponentFixture<StudentTopbar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentTopbar],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentTopbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
