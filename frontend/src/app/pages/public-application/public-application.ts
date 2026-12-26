
import { Component, OnInit, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import * as L from 'leaflet';

@Component({
  selector: 'app-public-application',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './public-application.html',
  styleUrls: ['./public-application.css']
})
export class PublicApplicationComponent implements OnInit, OnDestroy {

  schoolSlug = '';
  schoolName = 'Loading...';

  levels: any[] = [];

  // All standard blood groups
  bloodGroups: string[] = [
    'A+',
    'A-',
    'B+',
    'B-',
    'AB+',
    'AB-',
    'O+',
    'O-'
  ];

  isLoading = true;
  isSubmitting = false;

  successResponse: any = null;
  errorMessage = '';

  isOpen = false;
  closedMessage = '';

  map: L.Map | null = null;
  marker: L.Marker | null = null;

  formData: any = {
    studentFirstName: '',
    studentLastName: '',
    dateOfBirth: '',
    gender: 'MALE',
    nationality: 'Tunisian',
    bloodGroup: '',
    requestedLevelId: '',

    previousSchoolName: '',
    previousLevelName: '',
    previousYearAverage: null,

    fatherName: '',
    fatherCin: '',
    fatherPhone: '',
    fatherEmail: '',
    fatherProfession: '',

    motherName: '',
    motherCin: '',
    motherPhone: '',
    motherEmail: '',
    motherProfession: '',

    guardianName: '',
    guardianCin: '',
    guardianPhone: '',
    guardianRelation: '',

    allergies: '',
    medicalConditions: '',
    doctorName: '',
    doctorPhone: '',

    address: '',
    city: '',
    stateProvince: '',
    postalCode: '',

    latitude: null,
    longitude: null
  };

  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.schoolSlug = this.route.snapshot.paramMap.get('slug') || '';

    if (!this.schoolSlug) {
      this.errorMessage = 'Invalid school link.';
      this.isLoading = false;
      return;
    }

    this.http
      .get(`http://localhost:3000/api/public/admissions/form/${this.schoolSlug}`)
      .subscribe({
        next: (res: any) => {
          this.schoolName = res.schoolName;
          this.levels = res.levels || [];
          this.isOpen = res.isOpen;
          this.closedMessage = res.message;

          this.isLoading = false;

          this.cdr.detectChanges();

          if (this.isOpen) {
            setTimeout(() => {
              this.initMap();
            }, 100);
          }
        },

        error: (err) => {
          console.error(err);

          this.errorMessage =
            'Could not load the school application form.';

          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  initMap(): void {
    const mapContainer = document.getElementById('map');

    if (!mapContainer) {
      console.error('Map container not found!');
      return;
    }

    if (!this.map) {
      this.map = L.map(mapContainer).setView(
        [36.8065, 10.1815],
        10
      );

      L.tileLayer(
        'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution: '© OpenStreetMap contributors'
        }
      ).addTo(this.map);

      this.map.on('click', (e: L.LeafletMouseEvent) => {
        const lat = e.latlng.lat;
        const lng = e.latlng.lng;

        this.formData.latitude = lat;
        this.formData.longitude = lng;

        if (this.marker) {
          this.map!.removeLayer(this.marker);
        }

        this.marker = L.marker([lat, lng])
          .addTo(this.map!)
          .bindPopup('Home Location')
          .openPopup();

        this.cdr.detectChanges();
      });
    }

    setTimeout(() => {
      this.map?.invalidateSize();
    }, 200);
  }

  onSubmit(): void {
    if (this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    this.http
      .post(
        `http://localhost:3000/api/public/admissions/submit/${this.schoolSlug}`,
        this.formData
      )
      .subscribe({
        next: (res: any) => {
          this.successResponse = res;
          this.isSubmitting = false;

          this.cdr.detectChanges();
        },

        error: (err) => {
          console.error(err);

          this.errorMessage =
            err.error?.message ||
            'Something went wrong. Please try again.';

          this.isSubmitting = false;

          this.cdr.detectChanges();
        }
      });
  }

  ngOnDestroy(): void {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }
}