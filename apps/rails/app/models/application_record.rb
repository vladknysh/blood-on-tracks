class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class

  # created_at comes from the column default, as text in the wire format.
  self.record_timestamps = false
end
