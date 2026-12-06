import { Component } from "@angular/core";
import { MapaComponent } from "./mapa/mapa.component";

@Component({
  selector: "app-root",
  standalone: true,
  imports: [MapaComponent],
  templateUrl: "./app.component.html"
})
export class AppComponent {}
