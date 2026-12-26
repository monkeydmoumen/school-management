import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UnassignedStudents } from './unassigned-students';

describe('UnassignedStudents', () => {
  let component: UnassignedStudents;
  let fixture: ComponentFixture<UnassignedStudents>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UnassignedStudents],
    }).compileComponents();

    fixture = TestBed.createComponent(UnassignedStudents);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
