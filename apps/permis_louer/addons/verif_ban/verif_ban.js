const verifBan = (function () {
  let _layerId = "permis_louer";
  let _codeInsee = "81004";
  let _docsBasePath = "apps/permis_louer/docs/";
  let _markerLayer = null;
  let _debounceTimer = null;

  function _initUI() {
    if (document.getElementById("verif-ban-box")) return;

    const container = document.createElement("div");
    container.id = "verif-ban-box";
    container.style.cssText =
      "position: fixed; top: 75px; left: 50%; transform: translateX(-50%); z-index: 500;" +
      "background: #fff; padding: 12px 14px; border-radius: 6px;" +
      "box-shadow: 0 2px 12px rgba(0,0,0,0.25); width: 340px;" +
      "font-family: sans-serif; font-size: 13px; border: 1px solid #ddd;";

    container.innerHTML =
      '<div style="font-weight:bold; margin-bottom:6px; color:#2c3e50;">' +
      "Vérifier une adresse (Permis de louer)" +
      "</div>" +
      '<input type="text" id="verif-ban-input" placeholder="Ex: 12 rue..." ' +
      'style="width:100%; padding:7px 9px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box;" />' +
      '<ul id="verif-ban-suggestions" ' +
      'style="list-style:none; margin:4px 0 0 0; padding:0; max-height:160px; overflow-y:auto; border:1px solid #eee; display:none; background:#fff;">' +
      "</ul>" +
      '<div id="verif-ban-result" style="margin-top:8px; display:none; padding:9px; border-radius:4px; line-height:1.4;"></div>';

    document.getElementById("page-content-wrapper").appendChild(container);

    _markerLayer = new ol.layer.Vector({
      source: new ol.source.Vector(),
      style: new ol.style.Style({
        image: new ol.style.Circle({
          radius: 7,
          fill: new ol.style.Fill({ color: "#e74c3c" }),
          stroke: new ol.style.Stroke({ color: "#fff", width: 2 }),
        }),
      }),
      zIndex: 999,
    });
    mviewer.getMap().addLayer(_markerLayer);

    const input = document.getElementById("verif-ban-input");
    input.addEventListener("input", function () {
      clearTimeout(_debounceTimer);
      const q = this.value.trim();
      if (q.length < 4) {
        document.getElementById("verif-ban-suggestions").style.display = "none";
        return;
      }
      _debounceTimer = setTimeout(function () {
        _searchBAN(q);
      }, 300);
    });
  }

  async function _searchBAN(query) {
    let url = "https://api-adresse.data.gouv.fr/search/?q=" + encodeURIComponent(query) + "&limit=5";
    if (_codeInsee) {
      url += "&citycode=" + encodeURIComponent(_codeInsee);
    }

    try {
      const resp = await fetch(url);
      const data = await resp.json();
      const list = document.getElementById("verif-ban-suggestions");
      list.innerHTML = "";

      if (!data.features || data.features.length === 0) {
        list.style.display = "none";
        return;
      }

      data.features.forEach(function (feat) {
        const li = document.createElement("li");
        li.textContent = feat.properties.label;
        li.style.cssText = "padding:6px 8px; cursor:pointer; border-bottom:1px solid #f0f0f0;";
        li.onmouseover = function () {
          li.style.background = "#f4f6f8";
        };
        li.onmouseout = function () {
          li.style.background = "#fff";
        };
        li.onclick = function () {
          document.getElementById("verif-ban-input").value = feat.properties.label;
          list.style.display = "none";
          _checkPointInPolygons(feat);
        };
        list.appendChild(li);
      });

      list.style.display = "block";
    } catch (err) {
      console.error("Erreur API BAN :", err);
    }
  }

  function _formatDateFR(isoDate) {
    if (!isoDate) return "";
    const parts = isoDate.split("-");
    return parts.length === 3 ? parts[2] + "/" + parts[1] + "/" + parts[0] : isoDate;
  }

  function _checkPointInPolygons(banFeature) {
    const lon = banFeature.geometry.coordinates[0];
    const lat = banFeature.geometry.coordinates[1];
    const ptTurf = turf.point([lon, lat]);

    const mapProj = mviewer.getMap().getView().getProjection();
    const coordsMap = ol.proj.fromLonLat([lon, lat], mapProj);

    _markerLayer.getSource().clear();
    _markerLayer.getSource().addFeature(new ol.Feature(new ol.geom.Point(coordsMap)));
    mviewer.getMap().getView().animate({ center: coordsMap, zoom: 17, duration: 500 });

    const targetLayerObj = mviewer.getLayer(_layerId);
    if (!targetLayerObj || !targetLayerObj.layer) {
      _showResult("warning", "Couche cible introuvable dans la carte.");
      return;
    }

    const olFeatures = targetLayerObj.layer.getSource().getFeatures();
    if (olFeatures.length === 0) {
      _showResult("warning", "Le périmètre n'est pas encore chargé.");
      return;
    }

    const format = new ol.format.GeoJSON();
    const geojsonPolygons = format.writeFeaturesObject(olFeatures, {
      dataProjection: "EPSG:4326",
      featureProjection: mapProj,
    });

    const matchedFeature = geojsonPolygons.features.find(function (poly) {
      return (
        (poly.geometry.type === "Polygon" || poly.geometry.type === "MultiPolygon") &&
        turf.booleanPointInPolygon(ptTurf, poly)
      );
    });

    if (matchedFeature) {
      const props = matchedFeature.properties || {};
      const dateMaj = _formatDateFR(props.date_maj);

      let linksHtml = "";
      if (props.deliberation || props.annexe) {
        linksHtml += '<div style="margin-top:6px; padding-top:6px; border-top:1px solid #b1dfbb; font-size:12px;">';
        if (props.deliberation) {
          linksHtml +=
            '<div><a href="' + _docsBasePath + props.deliberation + '" target="_blank" style="color:#155724; text-decoration:underline;">Consulter la délibération (PDF)</a></div>';
        }
        if (props.annexe) {
          linksHtml +=
            '<div style="margin-top:3px;"><a href="' + _docsBasePath + props.annexe + '" target="_blank" style="color:#155724; text-decoration:underline;">Consulter l\'annexe du périmètre (PDF)</a></div>';
        }
        linksHtml += "</div>";
      }

      _showResult(
        "oui",
        "<strong>OUI</strong> - Cette adresse est soumise au permis de louer." +
          (dateMaj ? '<div style="font-size:11px; margin-top:3px;">Périmètre en vigueur (MAJ : ' + dateMaj + ")</div>" : "") +
          linksHtml
      );
    } else {
      _showResult("non", "<strong>NON</strong> - Cette adresse n'est pas située dans le périmètre du permis de louer.");
    }
  }

  function _showResult(status, htmlMessage) {
    const box = document.getElementById("verif-ban-result");
    const styles = {
      oui: { bg: "#d4edda", color: "#155724", border: "#c3e6cb" },
      non: { bg: "#f8d7da", color: "#721c24", border: "#f5c6cb" },
      warning: { bg: "#fff3cd", color: "#856404", border: "#ffeeba" },
    };
    const s = styles[status] || styles.warning;
    box.style.display = "block";
    box.style.background = s.bg;
    box.style.color = s.color;
    box.style.border = "1px solid " + s.border;
    box.innerHTML = htmlMessage;
  }

  function _bootstrap() {
    const cfg = mviewer.customComponents?.["verif_ban"]?.config?.options;
    if (cfg) {
      if (cfg.targetLayerId) _layerId = cfg.targetLayerId;
      if (cfg.codeInsee !== undefined) _codeInsee = cfg.codeInsee;
      if (cfg.docsBasePath) _docsBasePath = cfg.docsBasePath;
    }

    if (!mviewer?.getMap?.()) {
      setTimeout(_bootstrap, 200);
      return;
    }

    if (typeof turf !== "undefined") {
      _initUI();
    } else {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@turf/turf@7/turf.min.js";
      script.onload = _initUI;
      document.head.appendChild(script);
    }
  }

  return {
    init: _bootstrap,
  };
})();

new CustomComponent("verif_ban", verifBan.init);
verifBan.init();