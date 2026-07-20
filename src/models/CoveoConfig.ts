export interface CoveoConfig {
    accessToken: string;
    organizationId: string;
    queryPipeline: string;
    searchHubContext: string;
    /**
     * Medtronic marks its org as HIPAA-hosted (`useHipaaEndPoint: 'true'` in the
     * page's globalSearchObject). HIPAA organizations only accept requests on the
     * dedicated HIPAA Search API host — the standard platform.cloud.coveo.com
     * host returns HTTP 401 "Invalid token" even for a token that is otherwise valid.
     */
    useHipaaEndPoint: boolean;
}