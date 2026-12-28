# Rails 8.2 will have `protect_from_forgery using: :header_only`, which trusts the browser's
# Sec-Fetch-Site header instead of a token in the form. This is the same rule for Rails 8.1:
# only the check is replaced, a refused request still raises InvalidAuthenticityToken (422).
module HeaderForgeryProtection
  extend ActiveSupport::Concern

  included do
    protect_from_forgery with: :exception
  end

  private

  def verified_request?
    request.get? || request.head? || (valid_request_origin? && same_site_fetch?)
  end

  # Browsers leave the header out on plain HTTP. The Origin check covers those requests.
  def same_site_fetch?
    case request.headers["Sec-Fetch-Site"]
    when "same-origin", "same-site" then true
    when nil then !request.ssl?
    else false
    end
  end
end
