import { Component, computed, input } from '@angular/core';
import * as echarts from 'echarts/core';
import { LineChart, LineSeriesOption } from 'echarts/charts';
import { GridComponent, GridComponentOption, LegendComponent, LegendComponentOption, TooltipComponent, TooltipComponentOption } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { Forecast, Observation } from './ratepilot.service';

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);
type ChartOptions = echarts.ComposeOption<LineSeriesOption | GridComponentOption | LegendComponentOption | TooltipComponentOption>;

@Component({
  selector: 'app-payment-chart',
  imports: [NgxEchartsDirective],
  providers: [provideEchartsCore({ echarts })],
  template: `
    <div echarts class="payment-chart" [options]="options()" role="img"
      aria-label="Exchange-rate history and simulated outlook in Indian rupees per British pound"></div>
  `,
})
export class PaymentChartComponent {
  readonly history = input.required<Observation[]>();
  readonly demo = input(false);
  readonly forecast = input<Forecast | null>(null);
  readonly options = computed<ChartOptions>(() => {
    const history = this.history();
    const forecast = this.forecast();
    const last = history.at(-1);
    const length = forecast?.median.length ?? 0;
    const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const dates = history.map(point => dateLabel.format(new Date(point.date)));
    const chartForecast = last && forecast?.observation_date === last.date ? forecast : null;
    if (last && chartForecast) {
      const next = new Date(last.date);
      for (let i = 0; i < length;) {
        next.setUTCDate(next.getUTCDate() + 1);
        if (!chartForecast.demo_mode && [0, 6].includes(next.getUTCDay())) continue;
        dates.push(dateLabel.format(next));
        i++;
      }
    }
    const hidden = history.slice(1).map(() => null);
    const track = (start: number | undefined, values: number[]) => [...hidden, start ?? null, ...values];
    const ranges = forecast?.high.map((high, index) => high - forecast.low[index]) ?? [];
    const historyLabel = this.demo() ? 'Demo history' : 'Published history';
    const series: LineSeriesOption[] = [{
      type: 'line', name: historyLabel, data: history.map(point => point.rate),
      showSymbol: false, lineStyle: { color: '#eeeaff', width: 3 }, itemStyle: { color: '#eeeaff' },
    }];
    if (forecast && chartForecast) {
      series.push({
        type: 'line', name: 'Lower estimate', data: track(last?.rate, forecast.low),
        lineStyle: { color: '#b4a3eb', width: 1, type: 'dotted' }, showSymbol: false,
      }, {
        type: 'line', name: 'Upper estimate', data: track(last?.rate, forecast.high),
        lineStyle: { color: '#b4a3eb', width: 1, type: 'dotted' }, showSymbol: false,
      }, {
        type: 'line', name: 'Middle estimate', data: track(last?.rate, forecast.median),
        lineStyle: { color: '#c9baff', width: 2, type: 'dashed' }, itemStyle: { color: '#c9baff' }, showSymbol: false,
      }, {
        type: 'line', name: 'Range base', data: track(last?.rate, forecast.low), stack: 'range',
        silent: true, showSymbol: false, lineStyle: { opacity: 0 }, tooltip: { show: false },
      }, {
        type: 'line', name: 'Simulated range', data: track(0, ranges), stack: 'range',
        silent: true, showSymbol: false, lineStyle: { opacity: 0 }, areaStyle: { color: '#8a6ddd', opacity: .37 },
        itemStyle: { color: '#a68bea' }, tooltip: { show: false },
      });
    }
    return {
      animation: false,
      grid: { top: 42, right: 14, bottom: 85, left: 54 },
      legend: { bottom: 0, textStyle: { color: '#c3c0cf' }, data: chartForecast ? [historyLabel, 'Middle estimate', 'Simulated range'] : [historyLabel] },
      tooltip: { trigger: 'axis', confine: true, backgroundColor: '#202027', borderColor: '#47434e', textStyle: { color: '#f3f1f8' }, valueFormatter: value => typeof value === 'number' ? '₹' + value.toFixed(2) : '—' },
      xAxis: { type: 'category', name: 'Date', nameTextStyle: { color: '#c3c0cf' }, nameLocation: 'middle', nameGap: 26, data: dates, axisLabel: { hideOverlap: true, color: '#c3c0cf' } },
      yAxis: { type: 'value', name: '₹ per £1', nameTextStyle: { color: '#c3c0cf' }, scale: true, axisLabel: { color: '#c3c0cf' }, splitLine: { lineStyle: { color: '#36333f' } } },
      series,
    };
  });
}
