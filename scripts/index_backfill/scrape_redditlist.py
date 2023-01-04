import scrapy


class SubredditNameSpider(scrapy.Spider):
    name = "subreddits"

    def start_requests(self):

        start_urls = [
            "http://redditlist.com",
        ]
        for url in start_urls:
            yield scrapy.FormRequest(url=url, callback=self.parse)

    def parse(self, response):
        for quote in response.css("div.listing-item"):
            yield {
                "name": quote.css("span.subreddit-url a::text").get(),
            }

        next_page = response.css('li#next-page a::attr("href")').get()
        next_page = next_page.replace("?", "/?")
        if next_page is not None:
            yield response.follow(next_page, self.parse)
