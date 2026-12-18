import { Component, ViewEncapsulation } from "@angular/core";
import { MapaComponent } from "./components";

@Component({
  selector: "app-root",
  standalone: true,
  imports: [MapaComponent],
  templateUrl: "./app.component.html",
  styleUrl: "./app.component.scss",
  encapsulation: ViewEncapsulation.None
})
export class AppComponent {}
