import { chartRepository } from '../repositories/chartRepository';
import {
  ForecastLineResponse,
  ForecastLinesResponse,
  BuildupResponse,
  BuildupCompositionResponse,
  StackedBarResponse,
  WaterfallResponse,
  ForecastBridgeResponse,
  TreemapResponse,
  ForecastHealthResponse,
  DataQueryParams,
} from '../types';

export class ChartService {
  async getForecastLine(params: DataQueryParams = {}): Promise<ForecastLineResponse> {
    return chartRepository.getForecastLine(params);
  }

  async getForecastLines(params: DataQueryParams = {}): Promise<ForecastLinesResponse> {
    return chartRepository.getForecastLines(params);
  }

  async getBuildup(params: DataQueryParams = {}): Promise<BuildupResponse> {
    return chartRepository.getBuildup(params);
  }

  async getBuildupComposition(params: DataQueryParams = {}): Promise<BuildupCompositionResponse> {
    return chartRepository.getBuildupComposition(params);
  }

  async getStackedBar(params: DataQueryParams = {}): Promise<StackedBarResponse> {
    return chartRepository.getStackedBar(params);
  }

  async getWaterfall(params: DataQueryParams = {}): Promise<WaterfallResponse> {
    return chartRepository.getWaterfall(params);
  }

  async getForecastBridge(params: DataQueryParams = {}): Promise<ForecastBridgeResponse> {
    return chartRepository.getForecastBridge(params);
  }

  async getTreemap(params: DataQueryParams = {}): Promise<TreemapResponse> {
    return chartRepository.getTreemap(params);
  }

  async getForecastHealth(params: DataQueryParams = {}): Promise<ForecastHealthResponse> {
    return chartRepository.getForecastHealth(params);
  }
}

export const chartService = new ChartService();
