/*
* Data Visualization - Framework
* Copyright (C) University of Passau
*   Faculty of Computer Science and Mathematics
*   Chair of Cognitive sensor systems
* Maintenance:
*   2025, Alexander Gall <alexander.gall@uni-passau.de>
*
* All rights reserved.
*/

// ─── Axis handles (kept at module scope so renderScatterplot can update them) ───
let xAxis, yAxis, xAxisLabel, yAxisLabel;

// ─── Radar chart axis metadata ───────────────────────────────────────────────
let radarAxes, radarAxesAngle;

// ─── Numeric dimensions extracted from the loaded CSV ────────────────────────
let dimensions = [];

// ─── The three visual channels for the scatterplot dropdowns ─────────────────
let channels = ["scatterX", "scatterY", "size"];

// ─── Layout constants (set in init()) ────────────────────────────────────────
let margin, width, height, radius;

// ─── Top-level SVG <g> containers ────────────────────────────────────────────
let scatter, radar, dataTable;

// ─── State: parsed dataset + selection bookkeeping ───────────────────────────
let dataset = [];

// Maximum number of simultaneously selected points
const MAX_SEL = 8;

// Categorical colour palette – 8 easily distinguishable hues
const PALETTE = [
    "#e6194b", "#3cb44b", "#4363d8", "#f58231",
    "#911eb4", "#42d4f4", "#f032e6", "#bfef45"
];

// selectedItems: [{index, data, color, colorSlot}]
let selectedItems = [];
// Tracks which palette slots are free (sorted ascending so order is stable)
let freeSlots = PALETTE.map((_, i) => i);

// ─── Per-dimension radius scales for the radar chart ─────────────────────────
let radarScales = {};

// ─── Scatterplot linear scales (updated on every render) ─────────────────────
let xScale, yScale, sizeScale;


// ════════════════════════════════════════════════════════════════════════════
//  INIT  – called once from <body onload="init()">
// ════════════════════════════════════════════════════════════════════════════
function init() {

    // Layout constants – match the values used in the framework skeleton
    margin = { top: 20, right: 20, bottom: 20, left: 50 };
    width  = 600;
    height = 500;
    radius = width / 2;

    // Open the first tab by default
    document.getElementById("defaultOpen").click();

    // Reference to the data-table div (Tab 1)
    dataTable = d3.select("#dataTable");

    // ── Scatterplot SVG ──────────────────────────────────────────────────────
    scatter = d3.select("#sp")
        .append("svg")
        .attr("width",  width)
        .attr("height", height)
        .append("g");

    // ── Radar chart SVG – centred ────────────────────────────────────────────
    radar = d3.select("#radar")
        .append("svg")
        .attr("width",  width)
        .attr("height", height)
        .append("g")
        .attr("transform",
              "translate(" + (width / 2) + "," + (height / 2) + ")");

    // ── File-upload listener ─────────────────────────────────────────────────
    let fileInput = document.getElementById("upload");
    fileInput.addEventListener("change", function () {

        // Wipe all previous visualisations
        clear();

        let reader = new FileReader();
        reader.onloadend = function () {

            // Parse CSV → array of typed JS objects (d3.autoType converts
            // numeric strings to numbers automatically)
            let parsed = d3.csvParse(reader.result, d3.autoType);
            dataset = parsed;

            initVis(dataset);
            CreateDataTable(dataset);
            initDashboard(dataset);   // Part 2 hook (in dashboard.js)
        };
        reader.readAsText(fileInput.files[0]);
    });
}


// ════════════════════════════════════════════════════════════════════════════
//  initVis  – builds axes + menus and kicks off the first render
// ════════════════════════════════════════════════════════════════════════════
function initVis(_data) {
    if (!_data || _data.length === 0) return;

    // ── 1.  Extract numeric dimensions from the first row ───────────────────
    //        (skip the first column – it is the Name/ID label)
    const allKeys = Object.keys(_data[0]);
    dimensions = allKeys.filter(k => typeof _data[0][k] === "number");

    // Reset selection state for the new dataset
    selectedItems = [];
    freeSlots     = PALETTE.map((_, i) => i);

    // ── 2.  Per-dimension radar scales (0 → max value → 0…radius*0.75) ──────
    radarScales = {};
    dimensions.forEach(function (dim) {
        radarScales[dim] = d3.scaleLinear()
            .domain([0, d3.max(_data, function (d) { return +d[dim]; })])
            .range([0, radius * 0.75]);
    });

    // ── 3.  Scatterplot scales (ranges only; domains set in renderScatterplot) 
    xScale    = d3.scaleLinear().range([margin.left,
                                        width - margin.left - margin.right]);
    yScale    = d3.scaleLinear().range([height - margin.bottom - margin.top,
                                        margin.top]);
    sizeScale = d3.scaleSqrt().range([3, 22]);

    // ── 4.  Scatterplot axes ─────────────────────────────────────────────────
    yAxis = scatter.append("g")
        .attr("class", "axis")
        .attr("transform", "translate(" + margin.left + ")");

    // Y-axis label (rotated, on the left)
    yAxisLabel = scatter.append("text")
        .attr("class", "axisLabel")
        .attr("text-anchor", "middle")
        .attr("transform", "rotate(-90)")
        .attr("x", -(height / 2))
        .attr("y", 12)
        .style("fill", "black")
        .style("font-size", "11px");

    xAxis = scatter.append("g")
        .attr("class", "axis")
        .attr("transform",
              "translate(0," + (height - margin.bottom - margin.top) + ")");

    // X-axis label (centred below the axis)
    xAxisLabel = scatter.append("text")
        .attr("class", "axisLabel")
        .attr("text-anchor", "middle")
        .attr("x", width / 2)
        .attr("y", height - 2)
        .style("fill", "black")
        .style("font-size", "11px");

    // ── 5.  Radar chart axes + grid ──────────────────────────────────────────
    radarAxesAngle = (Math.PI * 2) / dimensions.length;

    const MAX_R  = radius * 0.75;   // tip of each axis line
    const TEXT_R = radius * 0.88;   // where axis labels sit
    const LEVELS = 5;               // number of concentric grid circles

    // Concentric grey grid circles
    for (let lvl = 1; lvl <= LEVELS; lvl++) {
        radar.append("circle")
            .attr("cx", 0).attr("cy", 0)
            .attr("r", MAX_R * lvl / LEVELS)
            .attr("fill", "none")
            .attr("stroke", "#bbb")
            .attr("stroke-dasharray", "3,3");
    }

    // Axis spokes
    radarAxes = radar.selectAll(".radarAxis")
        .data(dimensions)
        .enter()
        .append("g")
        .attr("class", "radarAxis");

    radarAxes.append("line")
        .attr("x1", 0).attr("y1", 0)
        .attr("x2", function (d, i) { return radarX(MAX_R, i); })
        .attr("y2", function (d, i) { return radarY(MAX_R, i); })
        .attr("stroke", "black");

    // Axis labels
    radar.selectAll(".radarAxisLabel")
        .data(dimensions)
        .enter()
        .append("text")
        .attr("class", "radarAxisLabel")
        .attr("text-anchor", "middle")
        .attr("dy", "0.35em")
        .attr("x", function (d, i) { return radarX(TEXT_R, i); })
        .attr("y", function (d, i) { return radarY(TEXT_R, i); })
        .style("font-size", "11px")
        .text(function (d) { return d; });

    // ── 6.  Populate the three dropdown menus ───────────────────────────────
    channels.forEach(function (c) { initMenu(c, dimensions); });
    channels.forEach(function (c) { refreshMenu(c); });

    // ── 7.  First render ─────────────────────────────────────────────────────
    renderScatterplot();
    renderRadarChart();
}


// ════════════════════════════════════════════════════════════════════════════
//  clear  – removes all SVG content before a new file is loaded
// ════════════════════════════════════════════════════════════════════════════
function clear() {
    scatter.selectAll("*").remove();
    radar.selectAll("*").remove();
    dataTable.selectAll("*").remove();
    d3.select("#legend").html("<b>Legend:</b><br/>");

    dataset        = [];
    dimensions     = [];
    selectedItems  = [];
    freeSlots      = PALETTE.map((_, i) => i);

    if (typeof clearDashboard === "function") clearDashboard();
}


// ════════════════════════════════════════════════════════════════════════════
//  CreateDataTable  – renders a styled HTML table in Tab 1
// ════════════════════════════════════════════════════════════════════════════
function CreateDataTable(_data) {
    if (!_data || _data.length === 0) return;

    const keys = Object.keys(_data[0]);

    const table = dataTable
        .append("table")
        .attr("class", "dataTableClass");

    // ── Header row ───────────────────────────────────────────────────────────
    table.append("thead")
        .append("tr")
        .selectAll("th")
        .data(keys)
        .enter()
        .append("th")
        .attr("class", "tableHeaderClass")
        .text(function (d) { return d; });

    // ── Body rows ────────────────────────────────────────────────────────────
    const tbody = table.append("tbody");

    const rows = tbody.selectAll("tr")
        .data(_data)
        .enter()
        .append("tr");

    rows.selectAll("td")
        .data(function (row) { return keys.map(function (k) { return row[k]; }); })
        .enter()
        .append("td")
        .attr("class", "tableBodyClass")
        .text(function (d) { return d; });

    // ── Hover highlight ──────────────────────────────────────────────────────
    rows
        .on("mouseover", function () {
            d3.select(this).style("background-color", "#ddeeff");
        })
        .on("mouseout", function () {
            d3.select(this).style("background-color", null);
        });
}


// ════════════════════════════════════════════════════════════════════════════
//  renderScatterplot  – draws / updates all dots with animated transitions
// ════════════════════════════════════════════════════════════════════════════
function renderScatterplot() {
    if (!dataset || dataset.length === 0) return;

    const xDim  = readMenu("scatterX");
    const yDim  = readMenu("scatterY");
    const szDim = readMenu("size");

    // Update scale domains to match the chosen dimensions
    xScale.domain([0, d3.max(dataset, function (d) { return +d[xDim]; })]);
    yScale.domain([0, d3.max(dataset, function (d) { return +d[yDim]; })]);
    sizeScale.domain([0, d3.max(dataset, function (d) { return +d[szDim]; })]);

    // Smooth 600 ms transition applied to both axes and dots
    const t = d3.transition().duration(600).ease(d3.easeCubicInOut);

    // ── Update axes ──────────────────────────────────────────────────────────
    yAxis.transition(t).call(d3.axisLeft(yScale).ticks(8));
    xAxis.transition(t).call(d3.axisBottom(xScale).ticks(8));

    yAxisLabel.text(yDim);
    xAxisLabel.text(xDim);

    // ── Bind data – use row index as the stable key ──────────────────────────
    const indexed = dataset.map(function (d, i) { return { d: d, i: i }; });

    const dots = scatter.selectAll(".dot").data(indexed, function (dd) { return dd.i; });

    // ENTER – new circles
    dots.enter()
        .append("circle")
        .attr("class", "dot")
        .attr("cx",    function (dd) { return xScale(+dd.d[xDim]); })
        .attr("cy",    function (dd) { return yScale(+dd.d[yDim]); })
        .attr("r",     function (dd) { return sizeScale(+dd.d[szDim]); })
        .attr("fill",  function (dd) { return dotFill(dd.i); })
        .attr("fill-opacity", 0.75)
        .attr("stroke", "#444")
        .attr("stroke-width", 0.5)
        .on("click", function (event, dd) { toggleSelect(dd.i, dd.d); })
        // Merge with UPDATE selection so transitions apply to both
        .merge(dots)
        .transition(t)
        .attr("cx",   function (dd) { return xScale(+dd.d[xDim]); })
        .attr("cy",   function (dd) { return yScale(+dd.d[yDim]); })
        .attr("r",    function (dd) { return sizeScale(+dd.d[szDim]); })
        .attr("fill", function (dd) { return dotFill(dd.i); });

    dots.exit().remove();
}


// ════════════════════════════════════════════════════════════════════════════
//  renderRadarChart  – draws polylines for every selected item
// ════════════════════════════════════════════════════════════════════════════
function renderRadarChart() {

    // Remove previously drawn lines and endpoint dots
    radar.selectAll(".radarLine").remove();
    radar.selectAll(".radarDot").remove();

    selectedItems.forEach(function (sel) {

        // Map each dimension to its [x, y] coordinate on the radar
        const pts = dimensions.map(function (dim, i) {
            const r = radarScales[dim](+sel.data[dim]);
            return [radarX(r, i), radarY(r, i)];
        });

        // Close the polygon by repeating the first point
        const closed = pts.concat([pts[0]]);

        // Draw filled polygon
        radar.append("path")
            .attr("class", "radarLine")
            .attr("d", d3.line()(closed))
            .attr("fill",         sel.color)
            .attr("fill-opacity", 0.12)
            .attr("stroke",       sel.color)
            .attr("stroke-width", 2);

        // Draw a dot at each axis endpoint
        pts.forEach(function (p) {
            radar.append("circle")
                .attr("class",        "radarDot")
                .attr("cx",           p[0])
                .attr("cy",           p[1])
                .attr("r",            4)
                .attr("fill",         sel.color)
                .attr("stroke",       "#fff")
                .attr("stroke-width", 1.5);
        });
    });

    renderLegend();
}


// ════════════════════════════════════════════════════════════════════════════
//  renderLegend  – rebuilds the legend div below the radar chart
// ════════════════════════════════════════════════════════════════════════════
function renderLegend() {
    const legendDiv = d3.select("#legend");
    legendDiv.html("<b>Legend:</b><br/>");

    selectedItems.forEach(function (sel) {
        // Use the first (non-numeric / label) column as the display name
        const labelKey = Object.keys(dataset[sel.index])[0];
        const name     = dataset[sel.index][labelKey];

        const row = legendDiv.append("div")
            .style("display",     "flex")
            .style("align-items", "center")
            .style("margin",      "3px 0");

        // Coloured circle
        row.append("span")
            .attr("class", "color-circle")
            .style("background-color", sel.color)
            .style("flex-shrink",      "0")
            .style("margin-right",     "6px");

        // Item name
        row.append("span")
            .text(name)
            .style("flex", "1");

        // Deselect button  [ x ]
        row.append("span")
            .attr("class", "close")
            .text("x")
            .on("click", function () { deselect(sel.index); });
    });
}


// ════════════════════════════════════════════════════════════════════════════
//  Selection helpers
// ════════════════════════════════════════════════════════════════════════════

/** Returns the fill colour for a scatterplot dot (selected colour or grey). */
function dotFill(i) {
    const sel = selectedItems.find(function (s) { return s.index === i; });
    return sel ? sel.color : "#888";
}

/** Toggle selection when a scatterplot dot is clicked. */
function toggleSelect(i, d) {
    const pos = selectedItems.findIndex(function (s) { return s.index === i; });

    if (pos >= 0) {
        // Already selected → deselect
        deselect(i);
    } else {
        // Not selected → add if capacity allows
        if (selectedItems.length >= MAX_SEL || freeSlots.length === 0) return;

        const slot  = freeSlots.shift();          // take the lowest free slot
        selectedItems.push({
            index:     i,
            data:      d,
            color:     PALETTE[slot],
            colorSlot: slot
        });

        renderScatterplot();
        renderRadarChart();
    }
}

/** Remove an item from the selection by its dataset index. */
function deselect(i) {
    const pos = selectedItems.findIndex(function (s) { return s.index === i; });
    if (pos < 0) return;

    const removed = selectedItems.splice(pos, 1)[0];

    // Return the slot to the pool in sorted order so colours stay stable
    freeSlots.push(removed.colorSlot);
    freeSlots.sort(function (a, b) { return a - b; });

    renderScatterplot();
    renderRadarChart();
}


// ════════════════════════════════════════════════════════════════════════════
//  Radar geometry helpers  (kept from the original framework)
// ════════════════════════════════════════════════════════════════════════════
function radarX(r, index) { return r * Math.cos(radarAngle(index)); }
function radarY(r, index) { return r * Math.sin(radarAngle(index)); }
function radarAngle(index){ return radarAxesAngle * index - Math.PI / 2; }


// ════════════════════════════════════════════════════════════════════════════
//  Menu helpers  (kept from the original framework, unchanged)
// ════════════════════════════════════════════════════════════════════════════
function initMenu(id, entries) {
    $("select#" + id).empty();
    entries.forEach(function (d) {
        $("select#" + id).append("<option>" + d + "</option>");
    });
    $("#" + id).selectmenu({
        select: function () { renderScatterplot(); }
    });
}

function refreshMenu(id) { $("#" + id).selectmenu("refresh"); }
function readMenu(id)    { return $("#" + id).val(); }


// ════════════════════════════════════════════════════════════════════════════
//  Tab switching  (kept from the original framework, unchanged)
// ════════════════════════════════════════════════════════════════════════════
function openPage(pageName, elmnt, color) {
    var i, tabcontent, tablinks;
    tabcontent = document.getElementsByClassName("tabcontent");
    for (i = 0; i < tabcontent.length; i++) {
        tabcontent[i].style.display = "none";
    }
    tablinks = document.getElementsByClassName("tablink");
    for (i = 0; i < tablinks.length; i++) {
        tablinks[i].style.backgroundColor = "";
    }
    document.getElementById(pageName).style.display = "block";
    elmnt.style.backgroundColor = color;
}
