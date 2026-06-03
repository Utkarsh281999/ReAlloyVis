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

// TODO: File for Part 2
// TODO: You can edit this file as you wish - add new methods, variables etc. or change/delete existing ones.

let chart1, chart2, chart3, chart4;

function initDashboard(_data) {

    clearDashboard();

    chart1 = d3.select("#chart1").append("svg")
        .attr("width", width).attr("height", height).append("g");
    chart2 = d3.select("#chart2").append("svg")
        .attr("width", width).attr("height", height).append("g");
    chart3 = d3.select("#chart3").append("svg")
        .attr("width", width).attr("height", height).append("g");
    chart4 = d3.select("#chart4").append("svg")
        .attr("width", width).attr("height", height).append("g");

    if (!_data || _data.length === 0) return;

    createChart1();
    createChart2();
    createChart3();
    createChart4();
}

function createChart1() { }
function createChart2() { }
function createChart3() { }
function createChart4() { }

function clearDashboard() {
    d3.select("#chart1").selectAll("*").remove();
    d3.select("#chart2").selectAll("*").remove();
    d3.select("#chart3").selectAll("*").remove();
    d3.select("#chart4").selectAll("*").remove();
}
