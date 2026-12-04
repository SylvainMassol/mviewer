const gpuParcelle = (function () {
  let _map = null;
  let _vectorLayer = null;
  let _isClickModeActive = false;
  let _mapClickKey = null;

  let _selectedInsee = null;
  let _sectionsCache = {};
  let _parcellesCache = {};
  let _currentSections = [];
  let _currentParcelles = [];

  const API_CADASTRE_BASE = "https://apicarto.ign.fr/api/cadastre";
  const API_GPU_BASE = "https://apicarto.ign.fr/api/gpu";
  const GEOPLATEFORME_GPU_DOCS = "https://data.geopf.fr/annexes/gpu/documents";

  // Liste officielle des 16 communes de la Communauté d'Agglomération de l'Albigeois
  const COMMUNES_C2A = [
    { insee: "81004", nom: "Albi" },
    { insee: "81018", nom: "Arthès" },
    { insee: "81052", nom: "Cambon" },
    { insee: "81059", nom: "Carlus" },
    { insee: "81063", nom: "Castelnau-de-Lévis" },
    { insee: "81076", nom: "Cunac" },
    { insee: "81078", nom: "Dénat" },
    { insee: "81097", nom: "Fréjairolles" },
    { insee: "81144", nom: "Lescure-d'Albigeois" },
    { insee: "81157", nom: "Marssac-sur-Tarn" },
    { insee: "81217", nom: "Puygouzon" },
    { insee: "81231", nom: "Rouffiac" },
    { insee: "81257", nom: "Saint-Juéry" },
    { insee: "81278", nom: "Saliès" },
    { insee: "81284", nom: "Le Séquestre" },
    { insee: "81297", nom: "Terssac" }
  ];

  // Ensemble complet des couches réglementaires du GPU
  const GPU_ENDPOINTS = [
    { id: "zone-urba", label: "Zonage PLU / PLUi", icon: "fa-map" },
    { id: "secteur-cc", label: "Carte Communale", icon: "fa-map-o" },
    { id: "prescription-surf", label: "Prescriptions (Surface)", icon: "fa-draw-polygon" },
    { id: "prescription-lin", label: "Prescriptions (Linéaire)", icon: "fa-minus" },
    { id: "prescription-pct", label: "Prescriptions (Ponctuel)", icon: "fa-map-pin" },
    { id: "info-surf", label: "Périmètres d'information (Surface)", icon: "fa-info-circle" },
    { id: "info-lin", label: "Périmètres d'information (Linéaire)", icon: "fa-info-circle" },
    { id: "info-pct", label: "Périmètres d'information (Ponctuel)", icon: "fa-info-circle" },
    { id: "assiette-sup-s", label: "Servitudes d'Utilité Publique (Surface)", icon: "fa-exclamation-triangle" },
    { id: "assiette-sup-l", label: "Servitudes d'Utilité Publique (Linéaire)", icon: "fa-exclamation-triangle" },
    { id: "assiette-sup-p", label: "Servitudes d'Utilité Publique (Ponctuel)", icon: "fa-exclamation-triangle" }
  ];

  function _normalize(str) {
    return str
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[-']/g, " ")
      .trim();
  }

  function _initUI() {
    if (document.getElementById("gpu-parcelle-box")) return;

    const container = document.createElement("div");
    container.id = "gpu-parcelle-box";
    container.style.cssText =
      "position: fixed; top: 75px; left: calc(50% + 125px); transform: translateX(-50%); z-index: 500;" +
      "background: #fff; padding: 12px 14px; border-radius: 6px;" +
      "box-shadow: 0 2px 12px rgba(0,0,0,0.25); width: 510px; max-width: calc(100vw - 290px);" +
      "font-family: sans-serif; font-size: 13px; border: 1px solid #ddd;";

    const ulStyle =
      "position:absolute; top:100%; left:0; right:0; list-style:none; margin:2px 0 0 0; padding:0; " +
      "max-height:190px; overflow-y:auto; border:1px solid #ccc; border-radius:4px; display:none; " +
      "background:#fff; z-index:1000; box-shadow:0 3px 8px rgba(0,0,0,0.15);";

    container.innerHTML =
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
        '<span style="font-weight:bold; color:#2c3e50;">Contraintes d\'urbanisme (GPU — Grand Albigeois)</span>' +
        '<button type="button" id="btn-gpu-select-map" class="btn btn-primary btn-xs" style="padding:3px 8px;">' +
          '<i class="fa fa-mouse-pointer"></i> Cliquer sur la carte' +
        '</button>' +
      '</div>' +
      '<div style="display:flex; gap:6px; align-items:center; position:relative;">' +
        '<div style="position:relative; width:195px;">' +
          '<input type="text" id="gpu-commune" placeholder="Commune (ex: Albi)" autocomplete="off" ' +
            'style="width:100%; padding:6px 8px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box;" />' +
          `<ul id="gpu-commune-suggestions" style="${ulStyle}"></ul>` +
        '</div>' +
        '<div style="position:relative; width:90px;">' +
          '<input type="text" id="gpu-section" placeholder="Section" maxlength="2" autocomplete="off" ' +
            'style="width:100%; padding:6px 8px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box; text-transform:uppercase;" />' +
          `<ul id="gpu-section-suggestions" style="${ulStyle}"></ul>` +
        '</div>' +
        '<div style="position:relative; flex:1;">' +
          '<input type="text" id="gpu-numero" placeholder="N° parcelle" maxlength="4" autocomplete="off" ' +
            'style="width:100%; padding:6px 8px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box;" />' +
          `<ul id="gpu-numero-suggestions" style="${ulStyle}"></ul>` +
        '</div>' +
        '<button type="button" id="btn-gpu-search-ref" class="btn btn-default btn-sm" style="padding:5px 10px;" title="Rechercher">' +
          '<i class="fa fa-search"></i>' +
        '</button>' +
      '</div>' +
      '<div id="gpu-loader" style="display:none; text-align:center; padding:12px 0 4px 0;">' +
        '<i class="fa fa-spinner fa-spin text-primary"></i> Interrogation Cadastre & GPU...' +
      '</div>' +
      '<div id="gpu-error" style="display:none; margin-top:8px; padding:8px; border-radius:4px; background:#f8d7da; color:#721c24; border:1px solid #f5c6cb; font-size:12px;"></div>' +
      '<div id="gpu-result-wrapper" style="display:none; margin-top:10px; border-top:1px solid #eee; padding-top:8px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
          '<span id="gpu-parcelle-title" style="font-size:12px; color:#2c3e50;"></span>' +
          '<button type="button" id="btn-gpu-clear-result" style="background:none; border:none; color:#888; font-size:16px; cursor:pointer; padding:0 4px;" title="Fermer les résultats">&times;</button>' +
        '</div>' +
        '<div id="gpu-results" style="max-height:calc(100vh - 250px); overflow-y:auto; padding-right:2px;"></div>' +
      '</div>';

    const target = document.getElementById("page-content-wrapper") || document.body;
    target.appendChild(container);

    _map = mviewer.getMap();
    _vectorLayer = new ol.layer.Vector({
      source: new ol.source.Vector(),
      style: new ol.style.Style({
        stroke: new ol.style.Stroke({ color: "#e74c3c", width: 3 }),
        fill: new ol.style.Fill({ color: "rgba(231, 76, 60, 0.2)" })
      }),
      zIndex: 999
    });
    _map.addLayer(_vectorLayer);

    _setupDropdowns();

    document.getElementById("btn-gpu-select-map").addEventListener("click", _toggleMapClick);
    document.getElementById("btn-gpu-search-ref").addEventListener("click", _fetchParcelleByRef);
    document.getElementById("btn-gpu-clear-result").addEventListener("click", function () {
      document.getElementById("gpu-result-wrapper").style.display = "none";
      _vectorLayer.getSource().clear();
    });
  }

  function _attachDropdown(inputEl, listEl, getMatchesFn, formatItemFn, onSelectFn, onEnterWithoutListFn) {
    let activeIdx = -1;

    function render() {
      const matches = getMatchesFn(inputEl.value);
      listEl.innerHTML = "";
      activeIdx = -1;

      if (!matches || matches.length === 0) {
        listEl.style.display = "none";
        return;
      }

      matches.forEach(function (item) {
        const li = document.createElement("li");
        li.innerHTML = formatItemFn(item);
        li.style.cssText = "padding:6px 9px; cursor:pointer; border-bottom:1px solid #f0f0f0; font-size:12px;";
        li.onmouseover = function () { li.style.background = "#f4f6f8"; };
        li.onmouseout = function () { li.style.background = "#fff"; };
        li.onclick = function () {
          listEl.style.display = "none";
          onSelectFn(item);
        };
        listEl.appendChild(li);
      });

      listEl.style.display = "block";
    }

    inputEl.addEventListener("input", render);
    inputEl.addEventListener("focus", render);

    inputEl.addEventListener("keydown", function (e) {
      const items = listEl.querySelectorAll("li");
      if (listEl.style.display === "none" || items.length === 0) {
        if (e.key === "Enter" && onEnterWithoutListFn) onEnterWithoutListFn();
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        items.forEach((el, i) => (el.style.background = i === activeIdx ? "#e9ecef" : "#fff"));
        items[activeIdx].scrollIntoView({ block: "nearest" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        items.forEach((el, i) => (el.style.background = i === activeIdx ? "#e9ecef" : "#fff"));
        items[activeIdx].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        const chosen = activeIdx >= 0 ? items[activeIdx] : items[0];
        if (chosen) chosen.click();
      } else if (e.key === "Escape") {
        listEl.style.display = "none";
      }
    });

    document.addEventListener("click", function (e) {
      if (!inputEl.contains(e.target) && !listEl.contains(e.target)) {
        listEl.style.display = "none";
      }
    });

    return { refresh: render };
  }

  function _setupDropdowns() {
    const inCommune = document.getElementById("gpu-commune");
    const ulCommune = document.getElementById("gpu-commune-suggestions");
    const inSection = document.getElementById("gpu-section");
    const ulSection = document.getElementById("gpu-section-suggestions");
    const inNumero = document.getElementById("gpu-numero");
    const ulNumero = document.getElementById("gpu-numero-suggestions");

    inCommune.addEventListener("input", function () {
      _selectedInsee = null;
      _currentSections = [];
      _currentParcelles = [];
    });

    _attachDropdown(
      inCommune,
      ulCommune,
      function (val) {
        const q = _normalize(val);
        if (!q) return COMMUNES_C2A;
        return COMMUNES_C2A.filter(c => {
          const nomNorm = _normalize(c.nom);
          const aliasMatch = c.insee === "81052" && "cambon d albi".includes(q);
          return nomNorm.includes(q) || c.insee.startsWith(q) || aliasMatch;
        });
      },
      function (c) {
        return `<span>${c.nom}</span> <small style="color:#888; float:right;">${c.insee}</small>`;
      },
      async function (c) {
        inCommune.value = c.nom;
        _selectedInsee = c.insee;
        inSection.value = "";
        inNumero.value = "";
        _currentParcelles = [];
        inSection.focus();
        await _loadSectionsForCommune(c.insee);
        sectionDropdown.refresh();
      },
      _fetchParcelleByRef
    );

    inSection.addEventListener("input", function () {
      _currentParcelles = [];
    });

    const sectionDropdown = _attachDropdown(
      inSection,
      ulSection,
      function (val) {
        const q = val.trim().toUpperCase();
        if (!_currentSections.length) return [];
        if (!q) return _currentSections;
        return _currentSections.filter(sec => sec.includes(q) || sec.replace(/^0/, "").startsWith(q));
      },
      function (sec) {
        return `<strong>${sec}</strong>`;
      },
      async function (sec) {
        inSection.value = sec;
        inNumero.value = "";
        inNumero.focus();
        if (_selectedInsee) {
          await _loadParcellesForSection(_selectedInsee, sec);
          numeroDropdown.refresh();
        }
      },
      _fetchParcelleByRef
    );

    const numeroDropdown = _attachDropdown(
      inNumero,
      ulNumero,
      function (val) {
        const q = val.trim();
        if (!_currentParcelles.length) return [];
        const qClean = q.replace(/^0+/, "");
        const filtered = !q
          ? _currentParcelles
          : _currentParcelles.filter(p => {
              const numClean = p.numero.replace(/^0+/, "");
              return p.numero.startsWith(q) || (qClean && numClean.startsWith(qClean));
            });
        return filtered.slice(0, 50);
      },
      function (p) {
        const surf = p.contenance ? `${p.contenance} m²` : "";
        return `<strong>${p.numero}</strong> <small style="color:#888; float:right;">${surf}</small>`;
      },
      function (p) {
        inNumero.value = p.numero;
        if (p.feature) {
          _processParcelle(p.feature);
        } else {
          _fetchParcelleByRef();
        }
      },
      _fetchParcelleByRef
    );
  }

  async function _loadSectionsForCommune(insee) {
    if (_sectionsCache[insee]) {
      _currentSections = _sectionsCache[insee];
      return;
    }
    const inSection = document.getElementById("gpu-section");
    inSection.placeholder = "...";
    try {
      const resp = await fetch(`${API_CADASTRE_BASE}/feuille?code_insee=${insee}&_limit=500`);
      const data = await resp.json();
      const uniqueSections = [...new Set((data.features || []).map(f => f.properties.section))].sort();
      _sectionsCache[insee] = uniqueSections;
      _currentSections = uniqueSections;
    } catch (e) {
      _currentSections = [];
    } finally {
      inSection.placeholder = "Section";
    }
  }

  async function _loadParcellesForSection(insee, section) {
    const key = `${insee}_${section}`;
    if (_parcellesCache[key]) {
      _currentParcelles = _parcellesCache[key];
      return;
    }
    const inNumero = document.getElementById("gpu-numero");
    inNumero.placeholder = "Chargement...";
    try {
      const resp = await fetch(`${API_CADASTRE_BASE}/parcelle?code_insee=${insee}&section=${section}&_limit=1000`);
      const data = await resp.json();
      const list = (data.features || [])
        .map(f => ({
          numero: f.properties.numero,
          contenance: f.properties.contenance,
          feature: f
        }))
        .sort((a, b) => a.numero.localeCompare(b.numero));
      _parcellesCache[key] = list;
      _currentParcelles = list;
    } catch (e) {
      _currentParcelles = [];
    } finally {
      inNumero.placeholder = "N° parcelle";
    }
  }

  function _resolveInsee() {
    if (_selectedInsee) return _selectedInsee;
    const typed = _normalize(document.getElementById("gpu-commune").value);
    if (!typed) return null;

    const exact = COMMUNES_C2A.find(c => {
      const alias = c.insee === "81052" && typed === "cambon d albi";
      return _normalize(c.nom) === typed || c.insee === typed || alias;
    });
    if (exact) {
      _selectedInsee = exact.insee;
      document.getElementById("gpu-commune").value = exact.nom;
      return exact.insee;
    }
    return null;
  }

  function _highlightParcelle(featureGeoJSON) {
    const source = _vectorLayer.getSource();
    source.clear();

    const format = new ol.format.GeoJSON();
    const olFeature = format.readFeature(featureGeoJSON, {
      dataProjection: "EPSG:4326",
      featureProjection: _map.getView().getProjection()
    });

    source.addFeature(olFeature);
    _map.getView().fit(olFeature.getGeometry().getExtent(), {
      padding: [60, 60, 60, 60],
      maxZoom: 18,
      duration: 500
    });
  }

  function _toggleMapClick() {
    _isClickModeActive = !_isClickModeActive;
    const btn = document.getElementById("btn-gpu-select-map");

    if (_isClickModeActive) {
      btn.classList.replace("btn-primary", "btn-warning");
      btn.innerHTML = '<i class="fa fa-times"></i> Annuler le clic';
      _map.getTargetElement().style.cursor = "crosshair";

      _mapClickKey = _map.on("singleclick", function (evt) {
        const coords4326 = ol.proj.toLonLat(evt.coordinate, _map.getView().getProjection());
        _toggleMapClick();
        _fetchParcelleByGeom({ type: "Point", coordinates: coords4326 });
      });
    } else {
      btn.classList.replace("btn-warning", "btn-primary");
      btn.innerHTML = '<i class="fa fa-mouse-pointer"></i> Cliquer sur la carte';
      _map.getTargetElement().style.cursor = "";
      if (_mapClickKey) {
        ol.Observable.unByKey(_mapClickKey);
        _mapClickKey = null;
      }
    }
  }

  async function _fetchParcelleByGeom(pointGeom) {
    _setLoading(true);
    try {
      const url = `${API_CADASTRE_BASE}/parcelle?geom=${encodeURIComponent(JSON.stringify(pointGeom))}`;
      const res = await fetch(url);
      const data = await res.json();

      if (!data.features || data.features.length === 0) {
        throw new Error("Aucune parcelle cadastrale trouvée à cet emplacement.");
      }
      await _processParcelle(data.features[0]);
    } catch (err) {
      _showError(err.message);
    } finally {
      _setLoading(false);
    }
  }

  async function _fetchParcelleByRef() {
    const insee = _resolveInsee();
    let section = document.getElementById("gpu-section").value.trim().toUpperCase();
    let numero = document.getElementById("gpu-numero").value.trim();

    if (!insee) {
      _showError("Veuillez sélectionner une commune de l'Albigeois dans la liste.");
      return;
    }
    if (!section || !numero) {
      _showError("Veuillez renseigner la section et le numéro de parcelle.");
      return;
    }

    section = section.padStart(2, "0");
    numero = numero.padStart(4, "0");

    const cacheKey = `${insee}_${section}`;
    if (_parcellesCache[cacheKey]) {
      const cached = _parcellesCache[cacheKey].find(p => p.numero === numero);
      if (cached && cached.feature) {
        await _processParcelle(cached.feature);
        return;
      }
    }

    _setLoading(true);
    try {
      const url = `${API_CADASTRE_BASE}/parcelle?code_insee=${insee}&section=${section}&numero=${numero}`;
      const res = await fetch(url);
      const data = await res.json();

      if (!data.features || data.features.length === 0) {
        throw new Error(`Parcelle introuvable (${document.getElementById("gpu-commune").value} - ${section} ${numero}).`);
      }
      await _processParcelle(data.features[0]);
    } catch (err) {
      _showError(err.message);
    } finally {
      _setLoading(false);
    }
  }

  // Construit l'URL exacte sur la Géoplateforme :
  // https://data.geopf.fr/annexes/gpu/documents/{partition}/{docId}/{nomfic}
  function _resolveFeaturePdfUrl(props, docHashByPartition, fallbackDocHash) {
    if (props.urlfic) return props.urlfic;

    if (props.nomfic) {
      const partition = props.partition || props.idurba;
      const docHash = (partition && docHashByPartition[partition]) || fallbackDocHash;
      if (partition && docHash) {
        return `${GEOPLATEFORME_GPU_DOCS}/${encodeURIComponent(partition)}/${encodeURIComponent(docHash)}/${encodeURIComponent(props.nomfic)}`;
      }
    }
    return null;
  }

  async function _processParcelle(parcelleFeature) {
    _setLoading(true);
    try {
      _highlightParcelle(parcelleFeature);
      const props = parcelleFeature.properties;
      const geom = parcelleFeature.geometry;

      const matchCommune = COMMUNES_C2A.find(c => c.insee === props.code_insee);
      if (matchCommune) {
        document.getElementById("gpu-commune").value = matchCommune.nom;
        _selectedInsee = matchCommune.insee;
        _loadSectionsForCommune(matchCommune.insee);
      } else if (props.nom_com) {
        document.getElementById("gpu-commune").value = props.nom_com;
        _selectedInsee = props.code_insee;
      }
      if (props.section) document.getElementById("gpu-section").value = props.section;
      if (props.numero) document.getElementById("gpu-numero").value = props.numero;

      // 1. Interrogation de /document (pour récupérer l'id hash + la partition) et des couches GPU en parallèle
      const docPromise = fetch(`${API_GPU_BASE}/document`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ geom: geom })
      })
        .then(r => r.json())
        .then(d => d.features || [])
        .catch(() => []);

      const layersPromises = GPU_ENDPOINTS.map(async (ep) => {
        try {
          const response = await fetch(`${API_GPU_BASE}/${ep.id}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ geom: geom })
          });
          const geojson = await response.json();
          return { endpoint: ep, features: geojson.features || [] };
        } catch (e) {
          return { endpoint: ep, features: [], error: true };
        }
      });

      const [docFeatures, results] = await Promise.all([docPromise, Promise.all(layersPromises)]);

      // Indexation partition -> id hash (ex: "DU_248100737" -> "bac77a7d0ec36dc1ca3c2af76eb822fc")
      const docHashByPartition = {};
      let fallbackDocHash = null;
      docFeatures.forEach((df) => {
        const p = df.properties || {};
        const docId = p.id || df.id;
        const partition = p.partition || p.idurba;
        if (docId) {
          if (!fallbackDocHash) fallbackDocHash = docId;
          if (partition) docHashByPartition[partition] = docId;
        }
      });

      _renderResults(props, docHashByPartition, fallbackDocHash, results);
    } catch (err) {
      _showError(err.message);
    } finally {
      _setLoading(false);
    }
  }

  function _renderResults(parcelleProps, docHashByPartition, fallbackDocHash, gpuResults) {
    const box = document.getElementById("gpu-parcelle-box");
    box.style.width = "720px";

    document.getElementById("gpu-parcelle-title").innerHTML =
      `<strong>${parcelleProps.nom_com || parcelleProps.code_insee}</strong> — Section <strong>${parcelleProps.section}</strong> N° <strong>${parcelleProps.numero}</strong> (${parcelleProps.contenance || "?"} m²)`;

    const container = document.getElementById("gpu-results");
    let html = "";
    let totalConstraints = 0;

    gpuResults.forEach((group) => {
      if (group.features.length > 0) {
        totalConstraints += group.features.length;
        html +=
          `<div style="font-weight:bold; color:#2c3e50; border-bottom:1px solid #e0e0e0; padding-bottom:3px; margin:10px 0 6px 0; font-size:12px;">` +
            `<i class="fa ${group.endpoint.icon}"></i> ${group.endpoint.label} (${group.features.length})` +
          `</div>` +
          `<div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:6px;">`;

        group.features.forEach((feat) => {
          const p = feat.properties;
          const titre = p.libelle || p.libelong || p.suptype || p.typezone || "Contrainte identifiée";
          const detail = p.libelong && p.libelong !== titre ? p.libelong : (p.txt || p.nomsuplitt || "");
          const pdfUrl = _resolveFeaturePdfUrl(p, docHashByPartition, fallbackDocHash);
          const linkLabel = p.nomfic ? `Règlement / pièce : ${p.nomfic}` : "Consulter la fiche (PDF)";

          const docLinkHtml = pdfUrl
            ? `<div style="margin-top:4px; padding-top:3px; border-top:1px dashed #dce1e5;">` +
                `<a href="${pdfUrl}" target="_blank" style="font-size:11px; color:#1f618d; font-weight:600; text-decoration:none; word-break:break-all;">` +
                  `<i class="fa fa-file-pdf-o" style="color:#c0392b;"></i> ${linkLabel}` +
                `</a>` +
              `</div>`
            : "";

          html +=
            `<div style="background:#f8f9fa; border:1px solid #e2e6ea; border-radius:4px; padding:6px 8px; font-size:12px; line-height:1.35;">` +
              `<strong>${titre}</strong>` +
              (detail ? `<div style="font-size:11px; color:#555; margin-top:2px;">${detail}</div>` : "") +
              docLinkHtml +
            `</div>`;
        });

        html += `</div>`;
      }
    });

    if (totalConstraints === 0) {
      html =
        `<div style="background:#d1ecf1; color:#0c5460; border:1px solid #bee5eb; padding:8px; border-radius:4px; font-size:12px;">` +
          `Aucune donnée numérisée trouvée sur le GPU pour cette parcelle.` +
        `</div>`;
    }

    container.innerHTML = html;
    document.getElementById("gpu-result-wrapper").style.display = "block";
  }

  function _setLoading(isLoading) {
    document.getElementById("gpu-loader").style.display = isLoading ? "block" : "none";
    document.getElementById("gpu-error").style.display = "none";
    if (isLoading) {
      document.getElementById("gpu-result-wrapper").style.display = "none";
    }
  }

  function _showError(msg) {
    const errDiv = document.getElementById("gpu-error");
    errDiv.textContent = msg;
    errDiv.style.display = "block";
  }

  function _bootstrap() {
    if (!mviewer?.getMap?.()) {
      setTimeout(_bootstrap, 200);
      return;
    }
    _initUI();
  }

  return {
    init: _bootstrap
  };
})();

new CustomComponent("gpu-parcelle", gpuParcelle.init);
gpuParcelle.init();