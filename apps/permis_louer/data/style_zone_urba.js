{
  // Génère un motif de hachures diagonales (45°) identique au symbole "hachure_diagonal" MapServer
  function createDiagonalHatch(color, width, spacing) {
    const canvas = document.createElement("canvas");
    canvas.width = spacing;
    canvas.height = spacing;
    const ctx = canvas.getContext("2d");

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(0, spacing);
    ctx.lineTo(spacing, 0);
    ctx.moveTo(-spacing / 2, spacing / 2);
    ctx.lineTo(spacing / 2, -spacing / 2);
    ctx.moveTo(spacing / 2, spacing * 1.5);
    ctx.lineTo(spacing * 1.5, spacing / 2);
    ctx.stroke();

    return ctx.createPattern(canvas, "repeat");
  }

  // Création d'un ol.style.Style plein (couleur + contour identique MapServer)
  function solidStyle(hexColor) {
    return new ol.style.Style({
      fill: new ol.style.Fill({ color: hexColor }),
      stroke: new ol.style.Stroke({ color: hexColor, width: 1 }),
    });
  }

  // Création d'un ol.style.Style hachuré (motif + contour couleur)
  function hatchStyle(hexColor, width = 6, spacing = 10) {
    return new ol.style.Style({
      fill: new ol.style.Fill({ color: createDiagonalHatch(hexColor, width, spacing) }),
      stroke: new ol.style.Stroke({ color: hexColor, width: 1 }),
    });
  }

  // Table de correspondance exhaustive des libellés PLUi (Mapfile -> OpenLayers)
  const STYLES_BY_LIBELLE = {};

  function registerClasses(libelles, styleObj) {
    libelles.forEach(function (lib) {
      STYLES_BY_LIBELLE[lib] = styleObj;
    });
  }

  // 1. Zones agricoles
  registerClasses(["Aal1", "Aal2", "Aal3", "Aal4", "Aal5"], solidStyle("#ffff73"));
  registerClasses(["Ag"], solidStyle("#ffffd2"));
  registerClasses(["As"], solidStyle("#ffffaa"));

  // 2. Zones naturelles
  registerClasses(["NL", "NL1", "NL2", "Ns"], solidStyle("#a3cd94"));
  registerClasses(["Nal1", "Nal3", "Nal4", "Nal5"], solidStyle("#a0fba5"));
  registerClasses(["Nc"], solidStyle("#c9d5b5"));
  registerClasses(["Ne"], solidStyle("#c9ffb5"));
  registerClasses(["Ng"], solidStyle("#dcffc8"));

  // 3. Zones à vocation d'activités économiques
  registerClasses(["AUA1b_B", "AUA1d_B"], hatchStyle("#c764dc", 6, 10));
  registerClasses(["AUA2_B", "AUA2a_B", "AUA2c_B"], hatchStyle("#dfa0ff", 6, 10));
  registerClasses(["AUA_F"], hatchStyle("#a900e6", 6, 10));
  registerClasses(["UA1a", "UA1b", "UA1c", "UA1d"], hatchStyle("#c764dc", 2, 8));
  registerClasses(["UA2", "UA2a", "UA2b", "UA2c", "UA2d"], solidStyle("#dfa0ff"));
  registerClasses(["UA3", "UA3a", "UA3b"], solidStyle("#e8dcff"));

  // 4. Zones à vocation d'équipements d'intérêts collectifs ou de services publics
  registerClasses(["AUIC1_F"], hatchStyle("#0070ff", 6, 10));
  registerClasses(["UIC1"], solidStyle("#4c9dd3"));
  registerClasses(["UIC2"], solidStyle("#73b2ff"));
  registerClasses(["UIC3"], solidStyle("#82a5d2"));
  registerClasses(["UIC4"], solidStyle("#8ca5b4"));
  registerClasses(["UIC5"], solidStyle("#99bcbc"));

  // 5. Zones à vocation mixte
  registerClasses(["AUM5_A", "AUM5_B", "AUM5a_B"], hatchStyle("#ffd096", 6, 10));
  registerClasses(["AUM6_A", "AUM6_B"], hatchStyle("#f9ee5a", 6, 10));
  registerClasses(["AUM7_A", "AUM7_B"], hatchStyle("#effa5a", 6, 10));
  registerClasses(["AUM_F"], hatchStyle("#fdb200", 6, 10));
  registerClasses(["AU_F"], hatchStyle("#e5e763", 6, 10));
  registerClasses(["U"], solidStyle("#e1e1e1"));
  registerClasses(["UM1", "UM1a"], solidStyle("#c78200"));
  registerClasses(["UM2"], solidStyle("#fdb200"));
  registerClasses(["UM3"], solidStyle("#fbd200"));
  registerClasses(["UM4"], solidStyle("#fcd069"));
  registerClasses(["UM5", "UM5a", "UM5b"], solidStyle("#fcd096"));
  registerClasses(["UM6", "UM6a", "UM6b", "UM6c", "UM6d"], solidStyle("#f9ee5a"));
  registerClasses(["UM7"], solidStyle("#f9ee80"));

  // Style de repli si un libellé n'est pas listé
  const DEFAULT_STYLE = new ol.style.Style({
    fill: new ol.style.Fill({ color: "rgba(180, 180, 180, 0.35)" }),
    stroke: new ol.style.Stroke({ color: "#888888", width: 1 }),
  });

  const styleZoneUrba = function (feature) {
    const libelle = feature.get("libelle") || feature.get("LIBELLE") || "";
    return STYLES_BY_LIBELLE[libelle] || DEFAULT_STYLE;
  };

  // Instanciation immédiate de la couche pour mviewer (opacité 80 % comme COMPOSITE OPACITY 80)
  const layer = new ol.layer.VectorTile({
    source: new ol.source.VectorTile({ format: new ol.format.MVT() }),
    style: styleZoneUrba,
    opacity: 0.5,
    declutter: true,
  });

  new CustomLayer("zone_urba_agglo", layer);

  function initPMTilesSource() {
    const archive = new pmtiles.PMTiles("apps/permis_louer/data/zone_urba_agglo.pmtiles");
    const source = new ol.source.VectorTile({
      format: new ol.format.MVT(),
      url: "pmtiles://{z}/{x}/{y}",
      tileLoadFunction: function (tile) {
        tile.setLoader(function (extent, resolution, projection) {
          const [z, x, y] = tile.tileCoord;
          archive
            .getZxy(z, x, y)
            .then(function (result) {
              if (!result || !result.data) {
                tile.setFeatures([]);
                return;
              }
              const features = tile.getFormat().readFeatures(result.data, {
                extent: extent,
                featureProjection: projection,
              });
              tile.setFeatures(features);
            })
            .catch(function (err) {
              console.error("Erreur lecture tuile PMTiles :", err);
              tile.setFeatures([]);
            });
        });
      },
    });
    layer.setSource(source);
  }

  if (typeof pmtiles !== "undefined") {
    initPMTilesSource();
  } else {
    const script = document.createElement("script");
    script.src = "https://unpkg.com/pmtiles@3.2.0/dist/pmtiles.js";
    script.onload = initPMTilesSource;
    document.head.appendChild(script);
  }
}