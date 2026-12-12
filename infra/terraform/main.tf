# AUCTUM Platform Infrastructure Blueprint (Google Cloud)
# Origin (asia-southeast1) and Desk (europe-west1) remain strictly separated;
# only verified Pub/Sub domain events cross the door between sides.

terraform {
  required_version = ">= 1.6.0"
}

variable "origin_project_id" {
  type = string
}

variable "desk_project_id" {
  type = string
}

locals {
  origin_region = "asia-southeast1"
  desk_region   = "europe-west1"
  pubsub_topics = [
    "plot.sealed.v1",
    "intake.graded.v1",
    "audit.sealed.v1",
    "payment.attested.v1",
    "container.sealed.v1",
    "lot.decided.v1",
    "canopy.alert.v1",
    "filing.submitted.v1",
    "register.updated.v1"
  ]
}
