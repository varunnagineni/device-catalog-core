import { IDevice } from "../models/IDevice";
import { ScraperConfig } from "../models/ScraperConfig";

export interface IScraperModule {
    scrape(config: ScraperConfig): Promise<IDevice[]>;
}