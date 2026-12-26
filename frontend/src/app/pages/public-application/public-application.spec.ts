import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PublicApplication } from './public-application';

describe('PublicApplication', () => {
  let component: PublicApplication;
  let fixture: ComponentFixture<PublicApplication>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PublicApplication],
    }).compileComponents();

    fixture = TestBed.createComponent(PublicApplication);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
